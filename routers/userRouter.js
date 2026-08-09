const express = require("express");

const userRouter = express.Router();

const {
    authMiddleware,
    allowOnlyUser
} = require("../middleware/authMiddleware");
const {multerHandler} = require('../services/multer')
const { saveOnboarding } = require("../controllers/userController");
const {uploadBodyImages} = require('../controllers/userController');
const {
    getMyPlan,
    getMyProfile,addProgress,getMyProgress,getMyAnalytics,
    createOrUpdateHabit,
    getAllHabits,
    getHabitForDate,
    updateHabitForDate,
    deleteHabitForDate,
    getStreak,
    uploadProgressPhoto,
    getProgressPhotos,
    getAiInsights
} = require("../controllers/userController");

userRouter.post(
    "/onboarding",
    authMiddleware,
    allowOnlyUser,
    saveOnboarding
);
userRouter.post(
    "/body-images",
    authMiddleware,
    allowOnlyUser,
    multerHandler.fields([
        { name: "front", maxCount: 1 },
        { name: "back", maxCount: 1 },
        { name: "left", maxCount: 1 },
        { name: "right", maxCount: 1 }
    ]),
    uploadBodyImages
);

userRouter.get(
    "/plan",
    authMiddleware,
    allowOnlyUser,
    getMyPlan
);
userRouter.get(
    "/profile",
    authMiddleware,
    allowOnlyUser,
    getMyProfile
);
userRouter.post(
    "/progress",
    authMiddleware,
    allowOnlyUser,
    addProgress
);
userRouter.get(
    "/progress",
    authMiddleware,
    allowOnlyUser,
    getMyProgress
);

userRouter.get(
    "/analytics",
    authMiddleware,
    allowOnlyUser,
    getMyAnalytics
);

// ===== Daily habit tracker =====
userRouter.post(
    "/progress/habits",
    authMiddleware,
    allowOnlyUser,
    createOrUpdateHabit
);
userRouter.get(
    "/progress/habits",
    authMiddleware,
    allowOnlyUser,
    getAllHabits
);
userRouter.get(
    "/progress/habits/:date",
    authMiddleware,
    allowOnlyUser,
    getHabitForDate
);
userRouter.patch(
    "/progress/habits/:date",
    authMiddleware,
    allowOnlyUser,
    updateHabitForDate
);
userRouter.delete(
    "/progress/habits/:date",
    authMiddleware,
    allowOnlyUser,
    deleteHabitForDate
);

// ===== Streak =====
userRouter.get(
    "/progress/streak",
    authMiddleware,
    allowOnlyUser,
    getStreak
);

// ===== Weekly progress photos =====
userRouter.post(
    "/progress/photos",
    authMiddleware,
    allowOnlyUser,
    multerHandler.single("photo"),
    uploadProgressPhoto
);
userRouter.get(
    "/progress/photos",
    authMiddleware,
    allowOnlyUser,
    getProgressPhotos
);

// ===== AI weekly progress insights =====
userRouter.get(
    "/progress/ai-insights",
    authMiddleware,
    allowOnlyUser,
    getAiInsights
);

module.exports = {userRouter};
