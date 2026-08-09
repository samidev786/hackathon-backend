const mongoose = require("mongoose");

const aiUsageSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
            required: true
        },

        feature: {
            type: String,
            enum: ["plan-generation", "chatbot", "image-moderation", "insights"],
            required: true
        },

        status: {
            type: String,
            enum: ["success", "failure"],
            required: true
        }
    },
    {
        timestamps: true
    }
);

const aiUsageModel = mongoose.model("aiUsage", aiUsageSchema);

module.exports = { aiUsageModel };
