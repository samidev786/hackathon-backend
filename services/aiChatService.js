// Shared chatbot logic used by both the REST endpoint (POST /ai/chat)
// and the Socket.IO real-time chat, so the two paths never behave
// differently. Reuses the existing chat model/schema - no new fields.

const { groq } = require("../config/groq");
const { userModel } = require("../models/user");
const { chatModel } = require("../models/chat");
const { logAiUsage, logSystemAction } = require("./logger");

class ChatServiceError extends Error {
    constructor(message, statusCode) {
        super(message);
        this.statusCode = statusCode;
    }
}

exports.ChatServiceError = ChatServiceError;

// Runs the same validation + AI call + save + logging that the original
// chatWithAI controller performed, returning the saved chat document.
// Throws ChatServiceError with a statusCode for expected failure cases.
exports.generateChatResponse = async (userId, message) => {
    if (!message || !message.trim()) {
        throw new ChatServiceError("Message is required", 400);
    }

    const user = await userModel
        .findById(userId)
        .select("-password");

    if (!user) {
        throw new ChatServiceError("User not found", 404);
    }

    const prompt = `
You are a helpful fitness and nutrition assistant.

User information:

Age: ${user.age}
Gender: ${user.gender}
Height: ${user.height}
Weight: ${user.weight}
Goal: ${user.goal}
Allergies: ${user.allergies?.join(", ") || "None"}
Workout type: ${user.workoutType}

User's question:
${message}

Give a helpful and concise answer.
Never recommend foods that conflict with the user's allergies.
`;

    try {
        const completion = await groq.chat.completions.create({
            model: "llama-3.3-70b-versatile",

            messages: [
                {
                    role: "system",
                    content:
                        "You are a helpful fitness and nutrition assistant."
                },
                {
                    role: "user",
                    content: prompt
                }
            ],

            temperature: 0.4
        });

        const answer =
            completion.choices[0].message.content;

        const chat = await chatModel.create({
            userId,
            message,
            response: answer
        });

        await logAiUsage(userId, "chatbot", "success");
        await logSystemAction(userId, "chatbot used", "User sent a message to the AI chatbot", user.role);

        return chat;

    } catch (err) {
        await logAiUsage(userId, "chatbot", "failure");

        if (err instanceof ChatServiceError) {
            throw err;
        }

        throw new ChatServiceError(err.message, 500);
    }
};
