const { aiUsageModel } = require("../models/aiUsage");
const { systemLogModel } = require("../models/systemLog");

// Records an AI feature usage event. Never throws - logging must not break
// the actual feature it is attached to.
exports.logAiUsage = async (userId, feature, status) => {
    try {
        await aiUsageModel.create({ userId, feature, status });
    } catch (err) {
        console.log("AI usage logging failed:", err.message);
    }
};

// Records a system/audit event. Never throws - logging must not break
// the actual action it is attached to.
exports.logSystemAction = async (userId, action, description, role) => {
    try {
        await systemLogModel.create({ userId, action, description, role });
    } catch (err) {
        console.log("System log failed:", err.message);
    }
};
