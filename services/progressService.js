// Shared habit-tracking / analytics logic used by both the REST progress
// controllers and the Socket.IO live-tracking handlers, so both paths
// always read/write the same MongoDB data the same way.

const { progressModel } = require("../models/progress");

class ProgressServiceError extends Error {
    constructor(message, statusCode) {
        super(message);
        this.statusCode = statusCode;
    }
}
exports.ProgressServiceError = ProgressServiceError;

// Normalizes any date/string to midnight UTC of that day, so a user only
// ever has ONE habit document per calendar day (upsert target).
const normalizeDate = (input) => {
    const d = input ? new Date(input) : new Date();
    if (isNaN(d.getTime())) {
        throw new ProgressServiceError("Invalid date", 400);
    }
    d.setUTCHours(0, 0, 0, 0);
    return d;
};
exports.normalizeDate = normalizeDate;

// A day counts as "successful" for streak purposes when the user logged
// meals and a workout, and met (or exceeded) their water/sleep targets
// for that day. Only fields that were actually set are considered.
const isDayComplete = (doc) => {
    if (!doc) return false;
    const mealsOk = !!doc.meals?.completed;
    const workoutOk = !!doc.workout?.completed;
    const waterOk =
        (doc.water?.target ?? 0) === 0 ||
        (doc.water?.glasses ?? 0) >= (doc.water?.target ?? 0);
    const sleepOk =
        (doc.sleep?.target ?? 0) === 0 ||
        (doc.sleep?.hours ?? 0) >= (doc.sleep?.target ?? 0);
    return mealsOk && workoutOk && waterOk && sleepOk;
};
exports.isDayComplete = isDayComplete;

// Upserts (creates or updates) the single habit document for a given
// user + calendar day. Only the fields provided are merged in.
// Always scoped to type: "habit" so this can never match/overwrite a
// weight-progress record that happens to share the same date.
exports.upsertHabit = async (userId, { date, meals, water, workout, sleep }) => {
    const day = normalizeDate(date);

    const update = { $set: { date: day, type: "habit" } };
    const setFields = {};
    if (meals) setFields.meals = meals;
    if (water) setFields.water = water;
    if (workout) setFields.workout = workout;
    if (sleep) setFields.sleep = sleep;
    Object.assign(update.$set, setFields);

    const habit = await progressModel.findOneAndUpdate(
        { userId, date: day, type: "habit" },
        update,
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    return habit;
};

exports.getHabitByDate = async (userId, date) => {
    const day = normalizeDate(date);
    return progressModel.findOne({ userId, date: day, type: "habit" });
};

exports.deleteHabitByDate = async (userId, date) => {
    const day = normalizeDate(date);
    return progressModel.findOneAndDelete({ userId, date: day, type: "habit" });
};

exports.listHabits = async (userId) => {
    return progressModel
        .find({ userId, type: "habit" })
        .sort({ date: 1 });
};

// Calculates current + longest streak from actual stored habit records
// (never a stored/fake counter). Explicitly scoped to type: "habit" so
// weight-only progress entries can never count as completed habit days.
exports.calculateStreak = async (userId) => {
    const docs = await progressModel
        .find({ userId, type: "habit" })
        .sort({ date: -1 });

    // Map date (yyyy-mm-dd) -> completion, for quick lookup.
    const completedDays = new Set();
    docs.forEach((doc) => {
        if (isDayComplete(doc)) {
            completedDays.add(normalizeDate(doc.date).getTime());
        }
    });

    const oneDay = 24 * 60 * 60 * 1000;

    // Current streak: walk backwards from today (allow today to be
    // incomplete/not-yet-logged without breaking the streak; start from
    // yesterday in that case).
    let cursor = normalizeDate(new Date());
    if (!completedDays.has(cursor.getTime())) {
        cursor = new Date(cursor.getTime() - oneDay);
    }

    let currentStreak = 0;
    while (completedDays.has(cursor.getTime())) {
        currentStreak += 1;
        cursor = new Date(cursor.getTime() - oneDay);
    }

    // Longest streak: scan all completed days for the longest consecutive run.
    const sortedTimes = Array.from(completedDays).sort((a, b) => a - b);
    let longestStreak = 0;
    let run = 0;
    let prevTime = null;
    for (const t of sortedTimes) {
        if (prevTime !== null && t - prevTime === oneDay) {
            run += 1;
        } else {
            run = 1;
        }
        longestStreak = Math.max(longestStreak, run);
        prevTime = t;
    }

    return { currentStreak, longestStreak };
};

exports.calculateBMI = (heightCm, weightKg) => {
    if (!heightCm || !weightKg) return null;
    const heightM = heightCm / 100;
    const bmi = weightKg / (heightM * heightM);
    return Math.round(bmi * 10) / 10;
};
