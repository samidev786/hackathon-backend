const mongoose = require("mongoose");

const planSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
            required: true
        },

        calories: {
            type: Number
        },

        macros: {
            protein: Number,
            carbs: Number,
            fats: Number
        },

        diet: [
            {
                meal: String,
                foods: [String]
            }
        ],

        workout: [
            {
                day: String,
                exercises: [
                    {
                        name: String,
                        sets: Number,
                        reps: Number
                    }
                ]
            }
        ],

        // ===== Admin plan-management additions (new) =====
        source: {
            type: String,
            enum: ["ai", "admin"],
            default: "ai"
        },

        status: {
            type: String,
            enum: ["approved", "flagged", "reviewed"],
            default: "approved"
        },

        assignedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
            default: null
        }
    },
    {
        timestamps: true
    }
);

const planModel = mongoose.model("plan", planSchema);

module.exports = { planModel };
