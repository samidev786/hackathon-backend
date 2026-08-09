const mongoose = require("mongoose");

const chatSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
            required: true
        },

        message: {
            type: String,
            required: true
        },

        response: {
            type: String,
            required: true
        },

        // ===== Admin chat-moderation addition (new) =====
        flagged: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

const chatModel = mongoose.model("chat", chatSchema);

module.exports = { chatModel };
