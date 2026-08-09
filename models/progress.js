const mongoose = require("mongoose");

// Original weight/bodyFat progress tracking fields are preserved exactly.
// Habit-tracker fields below were added to satisfy the PRD's daily habit
// tracker requirement, reusing this same collection instead of creating a
// duplicate model. Habit fields are optional so they never interfere with
// the existing weight-progress entries created by POST /user/progress.
const progressSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
            required: true
        },

        // Discriminator: this collection stores two conceptually different
        // kinds of records (weight/body progress vs daily habit logs).
        // Every query below MUST filter on this field so a habit operation
        // can never read/update/delete a weight-progress record (or vice
        // versa) that happens to share the same userId/date.
        type: {
            type: String,
            enum: ["weight", "habit"],
            default: "weight",
            required: true
        },

        weight: {
            type: Number
            // NOTE: previously `required: true`. Habit-only entries (created
            // via the /habits endpoints below) do not always include a
            // weight. The existing addProgress controller still enforces
            // weight as required at the request-validation level, so
            // existing behavior for that endpoint is unchanged.
        },

        bodyFat: {
            type: Number
        },

        notes: {
            type: String
        },

        // ===== Daily habit tracker (new) =====
        meals: {
            completed: { type: Boolean, default: false },
            count: { type: Number, default: 0 }
        },

        water: {
            glasses: { type: Number, default: 0 },
            target: { type: Number, default: 8 }
        },

        workout: {
            completed: { type: Boolean, default: false },
            duration: { type: Number, default: 0 }
        },

        sleep: {
            hours: { type: Number, default: 0 },
            target: { type: Number, default: 8 }
        },

        date: {
            type: Date,
            default: Date.now
        }
    },
    {
        timestamps: true
    }
);

// Speeds up the userId+type+date lookups used throughout habit CRUD
// and streak calculation, and reinforces one-habit-doc-per-day intent.
progressSchema.index({ userId: 1, type: 1, date: 1 });

const progressModel = mongoose.model(
    "progress",
    progressSchema
);

module.exports = { progressModel };
