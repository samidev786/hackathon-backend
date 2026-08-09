const mongoose = require("mongoose");

const systemLogSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user"
        },

        action: {
            type: String,
            required: true
        },

        description: {
            type: String
        },

        role: {
            type: String
        }
    },
    {
        timestamps: true
    }
);

const systemLogModel = mongoose.model("systemLog", systemLogSchema);

module.exports = { systemLogModel };
