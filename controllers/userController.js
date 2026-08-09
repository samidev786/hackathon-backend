const {userModel} = require('../models/user')
const {planModel} = require('../models/plan')
const {uploadImage} = require('../services/multer')
const { progressModel } = require("../models/progress");
const { progressPhotoModel } = require("../models/progressPhoto");
const cloudinary = require("cloudinary").v2;
const Groq = require("groq-sdk");
const { logAiUsage, logSystemAction } = require("../services/logger");
const {
    upsertHabit,
    getHabitByDate,
    deleteHabitByDate,
    listHabits,
    calculateStreak,
    calculateBMI,
    normalizeDate,
    ProgressServiceError
} = require("../services/progressService");
const { getIO } = require("../services/socket");

const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY
});

const moderateImage = async (imageUrl) => {
    try {
        const completion = await groq.chat.completions.create({
            model: "qwen/qwen3.6-27b",

            messages: [
                {
                    role: "system",
                    content: `
You are an image safety moderator.

Analyze the provided image and determine whether it is appropriate
to be uploaded to a fitness application.

Return ONLY valid JSON in this exact format:

{
    "safe": true,
    "reason": "short explanation"
}

Set safe to false if the image contains clearly inappropriate,
explicit, pornographic, or otherwise unsafe visual content.

Do not judge the person's body, appearance, weight, attractiveness,
fitness level, or physical condition.
`
                },
                {
                    role: "user",
                    content: [
                        {
                            type: "text",
                            text: "Moderate this image."
                        },
                        {
                            type: "image_url",
                            image_url: {
                                url: imageUrl
                            }
                        }
                    ]
                }
            ],

            temperature: 0,

            response_format: {
                type: "json_object"
            }
        });

        const result =
            completion.choices[0].message.content;
console.log("GROQ MODERATION RESPONSE:");
console.log(completion.choices[0].message.content);
        return JSON.parse(result);

    } catch (err) {
    console.log("IMAGE MODERATION ERROR:");
    console.log(err.response?.data || err.message || err);

    return null;
}
};

exports.saveOnboarding = async (req, res) => {
    try {

        const userId = req.user.id;

        const {
            age,
            gender,
            height,
            weight,
            goal,
            allergies,
            workoutType
        } = req.body;
        if(!age || !gender || !height || !weight || !goal || !allergies || !workoutType){
             return res.status(400).json({
                message: "bad requst, age gender not found!"
            });
        }

        const user = await userModel.findByIdAndUpdate(
            userId,
            {
                age,
                gender,
                height,
                weight,
                goal,
                allergies,
                workoutType
            },
            { new: true }
        ).select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        await logSystemAction(userId, "profile updated", "User updated fitness profile", user.role);

        return res.status(200).json({
            message: "Fitness profile saved successfully",
            user
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.uploadBodyImages = async (req, res) => {
    try {

        const userId = req.user.id;

        if (
            !req.files?.front ||
            !req.files?.back ||
            !req.files?.left ||
            !req.files?.right
        ) {
            return res.status(400).json({
                message: "All four body images are required"
            });
        }

        // =========================
        // 1. Upload images
        // =========================

        const front = await uploadImage(
            req.files.front[0].path
        );

        const back = await uploadImage(
            req.files.back[0].path
        );

        const left = await uploadImage(
            req.files.left[0].path
        );

        const right = await uploadImage(
            req.files.right[0].path
        );

        if (!front || !back || !left || !right) {
            return res.status(500).json({
                message: "Image upload failed"
            });
        }

        // =========================
        // 2. Moderate all images
        // =========================

        const images = {
            front,
            back,
            left,
            right
        };

        for (const [position, image] of Object.entries(images)) {

            const moderation = await moderateImage(image.url);

            if (!moderation || moderation.safe !== true) {

                await logAiUsage(userId, "image-moderation", "failure");

                // Delete rejected image from Cloudinary
                await cloudinary.uploader.destroy(
                    image.public_id
                );

                return res.status(400).json({
                    message: `${position} image rejected by moderation`,
                    reason:
                        moderation?.reason ||
                        "Image moderation failed"
                });
            }

            await logAiUsage(userId, "image-moderation", "success");
        }

        // =========================
        // 3. Save only approved URLs
        // =========================

        const user = await userModel.findByIdAndUpdate(
            userId,
            {
                bodyImages: {
                    front: front.url,
                    back: back.url,
                    left: left.url,
                    right: right.url
                }
            },
            { new: true }
        ).select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        await logSystemAction(userId, "image uploaded", "User uploaded body images", user.role);

        // =========================
        // 4. Success
        // =========================

        return res.status(200).json({
            message: "Body images uploaded and moderated successfully",
            bodyImages: user.bodyImages
        });

    } catch (err) {

        console.log(err);

        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getMyPlan = async (req, res) => {
    try {
        const userId = req.user.id;

        const plan = await planModel
            .findOne({ userId })
            .sort({ createdAt: -1 });

        if (!plan) {
            return res.status(404).json({
                message: "No fitness plan found"
            });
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

exports.getMyProfile = async (req, res) => {
    try {
        const userId = req.user.id;

        const user = await userModel
            .findById(userId)
            .select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        return res.status(200).json({
            message: "Profile fetched successfully",
            user
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.addProgress = async (req, res) => {
    try {

        const userId = req.user.id;

        const {
            weight,
            bodyFat,
            notes
        } = req.body;

        if (!weight) {
            return res.status(400).json({
                message: "Weight is required"
            });
        }

        const progress = await progressModel.create({
            userId,
            type: "weight",
            weight,
            bodyFat,
            notes
        });

        return res.status(201).json({
            message: "Progress added successfully",
            progress
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getMyProgress = async (req, res) => {
    try {
        const userId = req.user.id;

        const progress = await progressModel
            .find({ userId, type: "weight" })
            .sort({ date: 1 });

        return res.status(200).json({
            message: "Progress fetched successfully",
            progress
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getMyAnalytics = async (req, res) => {
    try {
        const userId = req.user.id;

        const progress = await progressModel
            .find({ userId, type: "weight" })
            .sort({ date: 1 });

        if (progress.length === 0) {
            return res.status(404).json({
                message: "No progress data found"
            });
        }

        const startingWeight = progress[0].weight;

        const currentWeight =
            progress[progress.length - 1].weight;

        const weightChange =
            currentWeight - startingWeight;

        const user = await userModel.findById(userId);
        const bmi = calculateBMI(user?.height, currentWeight);
        const { currentStreak, longestStreak } = await calculateStreak(userId);

        return res.status(200).json({
            message: "Analytics fetched successfully",

            analytics: {
                startingWeight,
                currentWeight,
                weightChange,
                totalRecords: progress.length,
                bmi,
                currentStreak,
                longestStreak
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
// DAILY HABIT TRACKER (meals / water / workout / sleep)
// Reuses the existing progressModel (extended, not duplicated).
// =======================================================================

exports.createOrUpdateHabit = async (req, res) => {
    try {
        const userId = req.user.id;
        const { date, meals, water, workout, sleep } = req.body;

        const habit = await upsertHabit(userId, { date, meals, water, workout, sleep });

        // Emit live tracking sync event AFTER MongoDB save succeeds.
        const io = getIO();
        if (io) {
            io.to(userId.toString()).emit("progress_updated", habit);
            io.to(userId.toString()).emit("habit_updated", habit);
            const streak = await calculateStreak(userId);
            io.to(userId.toString()).emit("streak_updated", streak);
        }

        return res.status(201).json({
            message: "Habit entry saved successfully",
            habit
        });

    } catch (err) {
        if (err instanceof ProgressServiceError) {
            return res.status(err.statusCode).json({ message: err.message });
        }
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getAllHabits = async (req, res) => {
    try {
        const userId = req.user.id;
        const habits = await listHabits(userId);
        return res.status(200).json({
            message: "Habits fetched successfully",
            habits
        });
    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getHabitForDate = async (req, res) => {
    try {
        const userId = req.user.id;
        const { date } = req.params;

        const habit = await getHabitByDate(userId, date);

        if (!habit) {
            return res.status(404).json({
                message: "No habit entry found for this date"
            });
        }

        return res.status(200).json({
            message: "Habit fetched successfully",
            habit
        });
    } catch (err) {
        if (err instanceof ProgressServiceError) {
            return res.status(err.statusCode).json({ message: err.message });
        }
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.updateHabitForDate = async (req, res) => {
    try {
        const userId = req.user.id;
        const { date } = req.params;
        const { meals, water, workout, sleep } = req.body;

        const habit = await upsertHabit(userId, { date, meals, water, workout, sleep });

        const io = getIO();
        if (io) {
            io.to(userId.toString()).emit("progress_updated", habit);
            io.to(userId.toString()).emit("habit_updated", habit);
            const streak = await calculateStreak(userId);
            io.to(userId.toString()).emit("streak_updated", streak);
        }

        return res.status(200).json({
            message: "Habit entry updated successfully",
            habit
        });
    } catch (err) {
        if (err instanceof ProgressServiceError) {
            return res.status(err.statusCode).json({ message: err.message });
        }
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.deleteHabitForDate = async (req, res) => {
    try {
        const userId = req.user.id;
        const { date } = req.params;

        const habit = await deleteHabitByDate(userId, date);

        if (!habit) {
            return res.status(404).json({
                message: "No habit entry found for this date"
            });
        }

        return res.status(200).json({
            message: "Habit entry deleted successfully"
        });
    } catch (err) {
        if (err instanceof ProgressServiceError) {
            return res.status(err.statusCode).json({ message: err.message });
        }
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getStreak = async (req, res) => {
    try {
        const userId = req.user.id;
        const streak = await calculateStreak(userId);
        return res.status(200).json({
            message: "Streak fetched successfully",
            ...streak
        });
    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

// =======================================================================
// WEEKLY PROGRESS PHOTOS
// Reuses the existing Cloudinary upload + moderation pipeline.
// =======================================================================

exports.uploadProgressPhoto = async (req, res) => {
    try {
        const userId = req.user.id;

        if (!req.file) {
            return res.status(400).json({
                message: "Progress photo file is required"
            });
        }

        const uploaded = await uploadImage(req.file.path);

        if (!uploaded) {
            return res.status(500).json({
                message: "Image upload failed"
            });
        }

        const moderation = await moderateImage(uploaded.url);

        if (!moderation || moderation.safe !== true) {
            await logAiUsage(userId, "image-moderation", "failure");
            await cloudinary.uploader.destroy(uploaded.public_id);

            return res.status(400).json({
                message: "Progress photo rejected by moderation",
                reason: moderation?.reason || "Image moderation failed"
            });
        }

        await logAiUsage(userId, "image-moderation", "success");

        const { date, week } = req.body;

        const photo = await progressPhotoModel.create({
            userId,
            imageUrl: uploaded.url,
            publicId: uploaded.public_id,
            date: date ? new Date(date) : new Date(),
            week: week ? Number(week) : undefined
        });

        await logSystemAction(userId, "progress photo uploaded", "User uploaded a weekly progress photo", req.user.role);

        return res.status(201).json({
            message: "Progress photo uploaded successfully",
            photo
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

exports.getProgressPhotos = async (req, res) => {
    try {
        const userId = req.user.id;

        const photos = await progressPhotoModel
            .find({ userId })
            .sort({ date: 1 });

        return res.status(200).json({
            message: "Progress photos fetched successfully",
            photos
        });
    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};

// =======================================================================
// AI-GENERATED WEEKLY PROGRESS INSIGHTS
// Uses only the user's real stored data - no fabricated insights.
// =======================================================================

exports.getAiInsights = async (req, res) => {
    try {
        const userId = req.user.id;

        const user = await userModel.findById(userId).select("-password");
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        const weightProgress = await progressModel.find({ userId, type: "weight" }).sort({ date: 1 });
        const habitProgress = await progressModel.find({ userId, type: "habit" }).sort({ date: 1 });
        const photos = await progressPhotoModel.find({ userId }).sort({ date: 1 });
        const { currentStreak, longestStreak } = await calculateStreak(userId);
        const bmi = calculateBMI(user.height, user.weight);

        const weightHistory = weightProgress
            .filter((p) => p.weight != null)
            .map((p) => ({ date: p.date, weight: p.weight }));

        const habitHistory = habitProgress.map((p) => ({
            date: p.date,
            meals: p.meals,
            water: p.water,
            workout: p.workout,
            sleep: p.sleep
        }));

        const dataSummary = `
User goal: ${user.goal}
BMI: ${bmi ?? "unknown"}
Current streak: ${currentStreak} days (longest: ${longestStreak})
Weight history: ${JSON.stringify(weightHistory)}
Habit history: ${JSON.stringify(habitHistory)}
Number of progress photos logged: ${photos.length}
`;

        const prompt = `
You are a fitness progress analyst. Based ONLY on the real user data below,
write a short, encouraging, and honest weekly progress insight (3-5 sentences).
Mention concrete trends you can see in the data (weight trend, habit
consistency, streak). Do not invent data that isn't present.

${dataSummary}
`;

        const completion = await groq.chat.completions.create({
            model: "llama-3.3-70b-versatile",
            messages: [
                { role: "system", content: "You analyze real fitness progress data and give honest, concise insights." },
                { role: "user", content: prompt }
            ],
            temperature: 0.4
        });

        const insight = completion.choices[0].message.content;

        await logAiUsage(userId, "insights", "success");
        await logSystemAction(userId, "AI insights generated", "User generated weekly AI progress insights", user.role);

        return res.status(200).json({
            message: "AI insights generated successfully",
            insight,
            basedOn: {
                bmi,
                currentStreak,
                longestStreak,
                weightRecords: weightHistory.length,
                habitRecords: habitHistory.length,
                photoCount: photos.length
            }
        });

    } catch (err) {
        await logAiUsage(req.user?.id, "insights", "failure");
        return res.status(500).json({
            message: "AI insights generation failed",
            error: err.message
        });
    }
};
