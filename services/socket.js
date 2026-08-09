// Socket.IO wiring for:
//   1) Real-time AI chatbot delivery (existing, unchanged behavior)
//   2) Live tracking sync for habits/progress (new)
//
// MongoDB remains the source of truth in both cases - Socket.IO only
// pushes the saved document to the connected client once it's persisted.

const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { userModel } = require("../models/user");
const { generateChatResponse, ChatServiceError } = require("./aiChatService");
const {
    upsertHabit,
    calculateStreak,
    ProgressServiceError
} = require("./progressService");

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

// Live in-memory map of userId -> Set of connected socket ids.
// This is only live-connection bookkeeping (not application data), so it
// is fine for it to live in memory per the PRD's own carve-out.
const onlineUsers = new Map();

let ioInstance = null;

exports.getIO = () => ioInstance;

// Lets other parts of the backend (e.g. admin deactivating a user) force
// that user's active sockets to disconnect immediately.
exports.disconnectUser = (userId) => {
    if (!ioInstance) return;
    const socketIds = onlineUsers.get(userId.toString());
    if (!socketIds) return;
    socketIds.forEach((id) => {
        const sock = ioInstance.sockets.sockets.get(id);
        if (sock) {
            sock.emit("force_disconnect", { message: "Account deactivated" });
            sock.disconnect(true);
        }
    });
};

exports.initSocket = (server) => {
    const io = new Server(server, {
        cors: {
            origin: FRONTEND_URL,
            methods: ["GET", "POST"]
        }
    });

    ioInstance = io;

    // Authenticate the socket using the same JWT used by authMiddleware.
    // The frontend should connect with:
    //   io(URL, { auth: { token: "<jwt>" } })
    io.use(async (socket, next) => {
        try {
            const token =
                socket.handshake.auth?.token ||
                socket.handshake.headers?.authorization?.split(" ")[1];

            if (!token) {
                return next(new Error("Authentication token not found"));
            }

            const { userId } = jwt.verify(token, process.env.JWT_SECRET);

            if (!userId) {
                return next(new Error("Invalid token"));
            }

            const user = await userModel.findById(userId);

            if (!user) {
                return next(new Error("User not found"));
            }

            if (user.isActive === false) {
                return next(new Error("Account deactivated"));
            }

            // The authenticated user is always the sender - the client
            // never gets to supply its own userId.
            socket.userId = user._id.toString();
            socket.userRole = user.role;

            next();

        } catch (err) {
            next(new Error("Authentication failed"));
        }
    });

    io.on("connection", (socket) => {
        console.log("User connected:", socket.id, "userId:", socket.userId);

        // Private room per user (not per socket) so replies reach every
        // tab/device the same user has open, and so User A can never
        // receive User B's data.
        socket.join(socket.userId);

        if (!onlineUsers.has(socket.userId)) {
            onlineUsers.set(socket.userId, new Set());
        }
        onlineUsers.get(socket.userId).add(socket.id);

        // ===== Existing AI chat (unchanged) =====
        socket.on("send_message", async (data) => {
            try {
                const message = data?.message;

                io.to(socket.userId).emit("ai_typing", { typing: true });

                const chat = await generateChatResponse(socket.userId, message);

                io.to(socket.userId).emit("ai_typing", { typing: false });

                // MongoDB save (inside generateChatResponse) happens
                // before this emit, so history and real-time stay in sync.
                io.to(socket.userId).emit("receive_message", chat);

            } catch (err) {
                io.to(socket.userId).emit("ai_typing", { typing: false });

                console.log("Socket chat error:", err.message);

                socket.emit("message_error", {
                    message:
                        err instanceof ChatServiceError
                            ? err.message
                            : "Unable to send message"
                });
            }
        });

        // ===== New: live tracking sync (habits/meals/water/workout/sleep) =====
        // Client emits: socket.emit("habit_update", { date, meals, water, workout, sleep })
        // The authenticated socket.userId - never a client-supplied userId -
        // determines whose record is updated.
        socket.on("habit_update", async (data) => {
            try {
                const habit = await upsertHabit(socket.userId, data || {});

                // Only emit AFTER MongoDB successfully saved the data.
                io.to(socket.userId).emit("progress_updated", habit);
                io.to(socket.userId).emit("habit_updated", habit);

                const streak = await calculateStreak(socket.userId);
                io.to(socket.userId).emit("streak_updated", streak);

            } catch (err) {
                console.log("Socket habit_update error:", err.message);

                socket.emit("habit_update_error", {
                    message:
                        err instanceof ProgressServiceError
                            ? err.message
                            : "Unable to update habit data"
                });
            }
        });

        socket.on("disconnect", () => {
            console.log("User disconnected:", socket.id);
            const set = onlineUsers.get(socket.userId);
            if (set) {
                set.delete(socket.id);
                if (set.size === 0) {
                    onlineUsers.delete(socket.userId);
                }
            }
        });
    });

    return io;
};
