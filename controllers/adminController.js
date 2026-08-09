const { userModel } = require("../models/user");
const { planModel } = require("../models/plan");
const { progressModel } = require("../models/progress");
const { chatModel } = require("../models/chat");
const { aiUsageModel } = require("../models/aiUsage");
const { systemLogModel } = require("../models/systemLog");
const { logSystemAction } = require("../services/logger");
const { disconnectUser } = require("../services/socket");
const mongoose = require("mongoose");

exports.getAllUsers = async (req, res) => {
    try {
        const { search, page = 1, limit = 20 } = req.query;

        let filter = {};

        if (search) {
            filter = {
                $or: [
                    { name: { $regex: search, $options: "i" } },
                    { email: { $regex: search, $options: "i" } }
                ]
            };
        }

        const pageNum = Math.max(parseInt(page) || 1, 1);
        const limitNum = Math.max(parseInt(limit) || 20, 1);

        const total = await userModel.countDocuments(filter);

        const users = await userModel
            .find(filter)
            .select("-password")
            .sort({ createdAt: -1 })
            .skip((pageNum - 1) * limitNum)
            .limit(limitNum);

        return res.status(200).json({
            message: "Users fetched successfully",
            users,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total
            }
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getUserById = async (req, res) => {
    try {
        const { id } = req.params;

        const user = await userModel
            .findById(id)
            .select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        const plans = await planModel
            .find({ userId: id })
            .sort({ createdAt: -1 });

        const progress = await progressModel
            .find({ userId: id, type: "weight" })
            .sort({ date: 1 });

        const habits = await progressModel
            .find({ userId: id, type: "habit" })
            .sort({ date: 1 });

        return res.status(200).json({
            message: "User fetched successfully",
            user,
            plans,
            progress,
            habits
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getDashboardStats = async (req, res) => {
    try {
        const totalUsers = await userModel.countDocuments({ role: "user" });
        const totalAdmins = await userModel.countDocuments({ role: "admin" });
        const totalPlans = await planModel.countDocuments();
        const totalProgress = await progressModel.countDocuments({ type: "weight" });
        const totalHabitRecords = await progressModel.countDocuments({ type: "habit" });
        const totalChats = await chatModel.countDocuments();
        const totalAiRequests = await aiUsageModel.countDocuments();

        const now = Date.now();
        const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000);
        const oneWeekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);

        const dau = await userModel.countDocuments({ lastLogin: { $gte: oneDayAgo } });
        const wau = await userModel.countDocuments({ lastLogin: { $gte: oneWeekAgo } });
        const activeUsers = await userModel.countDocuments({ isActive: { $ne: false } });
        const deactivatedUsers = await userModel.countDocuments({ isActive: false });

        return res.status(200).json({
            message: "Dashboard statistics fetched successfully",
            stats: {
                totalUsers,
                totalAdmins,
                totalPlans,
                totalProgress,
                totalHabitRecords,
                totalChats,
                totalAiRequests,
                activeUsers,
                deactivatedUsers,
                dau,
                wau
            }
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.updateUserRole = async (req, res) => {
    try {
        const { id } = req.params;
        const { role } = req.body;

        const allowedRoles = ["user", "admin"];

        if (!role || !allowedRoles.includes(role)) {
            return res.status(400).json({
                message: "Invalid role. Allowed roles: user, admin"
            });
        }

        const user = await userModel
            .findByIdAndUpdate(id, { role }, { new: true })
            .select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        await logSystemAction(
            req.user.id,
            "admin changed role",
            `Admin changed role of user ${id} to ${role}`,
            req.user.role
        );

        return res.status(200).json({
            message: "User role updated successfully",
            user
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.deleteUser = async (req, res) => {
    try {
        const { id } = req.params;

        const user = await userModel.findById(id);

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        await userModel.findByIdAndDelete(id);

        // Clean up data that belongs only to this user
        await planModel.deleteMany({ userId: id });
        await progressModel.deleteMany({ userId: id });
        await chatModel.deleteMany({ userId: id });

        await logSystemAction(
            req.user.id,
            "admin deleted user",
            `Admin deleted user ${id} (${user.email})`,
            req.user.role
        );

        return res.status(200).json({
            message: "User deleted successfully"
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getAiUsage = async (req, res) => {
    try {
        const total = await aiUsageModel.countDocuments();

        // Aggregate real counts per feature directly from MongoDB instead of
        // hardcoding individual countDocuments() calls per feature - this
        // way it automatically covers every feature value ever stored
        // (plan-generation, chatbot, image-moderation, insights, and any
        // future feature) without needing to be updated by hand again.
        const grouped = await aiUsageModel.aggregate([
            { $group: { _id: "$feature", count: { $sum: 1 } } }
        ]);

        // Start from the schema's declared enum so features with zero
        // usage so far still show up as 0 instead of being omitted.
        const featureEnum = aiUsageModel.schema.path("feature").enumValues;
        const counts = {};
        featureEnum.forEach((f) => { counts[f] = 0; });
        grouped.forEach((g) => { counts[g._id] = g.count; });

        const usage = await aiUsageModel
            .find()
            .populate("userId", "name email")
            .sort({ createdAt: -1 })
            .limit(200);

        return res.status(200).json({
            message: "AI usage fetched successfully",
            total,
            counts: {
                // Keep the original keys for backward compatibility with
                // any existing frontend that reads them directly...
                planGeneration: counts["plan-generation"] || 0,
                chatbot: counts["chatbot"] || 0,
                imageModeration: counts["image-moderation"] || 0,
                insights: counts["insights"] || 0,
                // ...plus the raw per-feature breakdown so any new
                // feature values are visible without another code change.
                byFeature: counts
            },
            usage
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getSystemLogs = async (req, res) => {
    try {
        const { page = 1, limit = 20 } = req.query;

        const pageNum = Math.max(parseInt(page) || 1, 1);
        const limitNum = Math.max(parseInt(limit) || 20, 1);

        const total = await systemLogModel.countDocuments();

        const logs = await systemLogModel
            .find()
            .populate("userId", "name email")
            .sort({ createdAt: -1 })
            .skip((pageNum - 1) * limitNum)
            .limit(limitNum);

        return res.status(200).json({
            message: "System logs fetched successfully",
            logs,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total
            }
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

// =======================================================================
// ADMIN — BAN / DEACTIVATE USERS
// =======================================================================

exports.updateUserStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { isActive } = req.body;

        if (typeof isActive !== "boolean") {
            return res.status(400).json({
                message: "isActive must be a boolean"
            });
        }

        const user = await userModel
            .findByIdAndUpdate(id, { isActive }, { new: true })
            .select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        if (isActive === false) {
            // Best-effort: disconnect any active sockets for this user.
            disconnectUser(id);
        }

        await logSystemAction(
            req.user.id,
            "admin changed user status",
            `Admin set isActive=${isActive} for user ${id}`,
            req.user.role
        );

        return res.status(200).json({
            message: `User ${isActive ? "activated" : "deactivated"} successfully`,
            user
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

// =======================================================================
// ADMIN — PLAN MANAGEMENT / AI OUTPUT MONITORING
// =======================================================================

exports.getAllPlans = async (req, res) => {
    try {
        const { page = 1, limit = 20, status, userId } = req.query;

        const pageNum = Math.max(parseInt(page) || 1, 1);
        const limitNum = Math.max(parseInt(limit) || 20, 1);

        let filter = {};
        if (status) filter.status = status;
        if (userId && mongoose.Types.ObjectId.isValid(userId)) filter.userId = userId;

        const total = await planModel.countDocuments(filter);

        const plans = await planModel
            .find(filter)
            .populate("userId", "name email")
            .sort({ createdAt: -1 })
            .skip((pageNum - 1) * limitNum)
            .limit(limitNum);

        return res.status(200).json({
            message: "Plans fetched successfully",
            plans,
            pagination: { page: pageNum, limit: limitNum, total }
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getPlanById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid plan id" });
        }

        const plan = await planModel
            .findById(id)
            .populate("userId", "name email");

        if (!plan) {
            return res.status(404).json({ message: "Plan not found" });
        }

        return res.status(200).json({
            message: "Plan fetched successfully",
            plan
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.updatePlan = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid plan id" });
        }

        const { calories, macros, diet, workout, status } = req.body;

        const updateFields = {};
        if (calories !== undefined) updateFields.calories = calories;
        if (macros !== undefined) updateFields.macros = macros;
        if (diet !== undefined) updateFields.diet = diet;
        if (workout !== undefined) updateFields.workout = workout;
        if (status !== undefined) {
            if (!["approved", "flagged", "reviewed"].includes(status)) {
                return res.status(400).json({ message: "Invalid status value" });
            }
            updateFields.status = status;
        }

        const plan = await planModel.findByIdAndUpdate(
            id,
            updateFields,
            { new: true }
        );

        if (!plan) {
            return res.status(404).json({ message: "Plan not found" });
        }

        await logSystemAction(
            req.user.id,
            "admin modified plan",
            `Admin edited plan ${id}`,
            req.user.role
        );

        return res.status(200).json({
            message: "Plan updated successfully",
            plan
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.createPlan = async (req, res) => {
    try {
        const { userId, calories, macros, diet, workout } = req.body;

        if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({ message: "Valid userId is required" });
        }

        const targetUser = await userModel.findById(userId);
        if (!targetUser) {
            return res.status(404).json({ message: "Target user not found" });
        }

        const plan = await planModel.create({
            userId,
            calories,
            macros,
            diet,
            workout,
            source: "admin",
            status: "approved",
            assignedBy: req.user.id
        });

        await logSystemAction(
            req.user.id,
            "admin created plan",
            `Admin created a custom plan for user ${userId}`,
            req.user.role
        );

        return res.status(201).json({
            message: "Plan created successfully",
            plan
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.deletePlan = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid plan id" });
        }

        const plan = await planModel.findByIdAndDelete(id);

        if (!plan) {
            return res.status(404).json({ message: "Plan not found" });
        }

        await logSystemAction(
            req.user.id,
            "admin deleted plan",
            `Admin deleted plan ${id}`,
            req.user.role
        );

        return res.status(200).json({
            message: "Plan deleted successfully"
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.assignPlan = async (req, res) => {
    try {
        const { id } = req.params;
        const { userId } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid plan id" });
        }
        if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({ message: "Valid userId is required" });
        }

        const targetUser = await userModel.findById(userId);
        if (!targetUser) {
            return res.status(404).json({ message: "Target user not found" });
        }

        const sourcePlan = await planModel.findById(id);
        if (!sourcePlan) {
            return res.status(404).json({ message: "Plan not found" });
        }

        // IMPORTANT: plans are user-owned records (userId is required on
        // the schema), so reassigning userId in place on the existing
        // document would silently strip the plan away from its current
        // owner. Assigning must instead create a COPY for the target user,
        // leaving the source plan (and its original owner) untouched.
        const assignedPlan = await planModel.create({
            userId,
            calories: sourcePlan.calories,
            macros: sourcePlan.macros,
            diet: sourcePlan.diet,
            workout: sourcePlan.workout,
            source: "admin",
            status: "approved",
            assignedBy: req.user.id
        });

        await logSystemAction(
            req.user.id,
            "admin assigned plan",
            `Admin assigned a copy of plan ${id} to user ${userId} (new plan ${assignedPlan._id})`,
            req.user.role
        );

        return res.status(201).json({
            message: "Plan assigned successfully",
            plan: assignedPlan
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

// =======================================================================
// ADMIN — CHATBOT MONITORING / MODERATION
// =======================================================================

exports.getAllChats = async (req, res) => {
    try {
        const { page = 1, limit = 20, flagged } = req.query;

        const pageNum = Math.max(parseInt(page) || 1, 1);
        const limitNum = Math.max(parseInt(limit) || 20, 1);

        let filter = {};
        if (flagged !== undefined) filter.flagged = flagged === "true";

        const total = await chatModel.countDocuments(filter);

        const chats = await chatModel
            .find(filter)
            .populate("userId", "name email")
            .sort({ createdAt: -1 })
            .skip((pageNum - 1) * limitNum)
            .limit(limitNum);

        return res.status(200).json({
            message: "Chats fetched successfully",
            chats,
            pagination: { page: pageNum, limit: limitNum, total }
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getUserChats = async (req, res) => {
    try {
        const { userId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({ message: "Invalid userId" });
        }

        const chats = await chatModel
            .find({ userId })
            .sort({ createdAt: -1 });

        return res.status(200).json({
            message: "User chats fetched successfully",
            chats
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.flagChat = async (req, res) => {
    try {
        const { id } = req.params;
        const { flagged } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: "Invalid chat id" });
        }
        if (typeof flagged !== "boolean") {
            return res.status(400).json({ message: "flagged must be a boolean" });
        }

        const chat = await chatModel.findByIdAndUpdate(id, { flagged }, { new: true });

        if (!chat) {
            return res.status(404).json({ message: "Chat not found" });
        }

        await logSystemAction(
            req.user.id,
            "admin moderated chat",
            `Admin set flagged=${flagged} on chat ${id}`,
            req.user.role
        );

        return res.status(200).json({
            message: "Chat moderation updated successfully",
            chat
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};
