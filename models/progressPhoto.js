const mongoose = require("mongoose");

// Stores only Cloudinary URL/public_id references - never raw image data.
const progressPhotoSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
            required: true
        },

        imageUrl: {
            type: String,
            required: true
        },

        publicId: {
            type: String,
            required: true
        },

        date: {
            type: Date,
            default: Date.now
        },

        week: {
            type: Number
        }
    },
    {
        timestamps: true
    }
);

const progressPhotoModel = mongoose.model(
    "progressPhoto",
    progressPhotoSchema
);

module.exports = { progressPhotoModel };
