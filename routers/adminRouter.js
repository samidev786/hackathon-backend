const express = require("express");

const adminRouter = express.Router();

const {
    authMiddleware,
    allowOnlyAdmin
} = require("../middleware/authMiddleware");

const {
    getAllUsers,
    getUserById,
    getDashboardStats,
    updateUserRole,
    deleteUser,
    getAiUsage,
    getSystemLogs,
    updateUserStatus,
    getAllPlans,
    getPlanById,
    updatePlan,
    createPlan,
    deletePlan,
    assignPlan,
    getAllChats,
    getUserChats,
    flagChat
} = require("../controllers/adminController");


adminRouter.get(
    "/dashboard",
    authMiddleware,
    allowOnlyAdmin,
    getDashboardStats
);

adminRouter.get(
    "/users",
    authMiddleware,
    allowOnlyAdmin,
   getAllUsers
);

adminRouter.get(
    "/users/:id",
    authMiddleware,
    allowOnlyAdmin,
    getUserById
);

adminRouter.patch(
    "/users/:id/role",
    authMiddleware,
    allowOnlyAdmin,
    updateUserRole
);

adminRouter.patch(
    "/users/:id/status",
    authMiddleware,
    allowOnlyAdmin,
    updateUserStatus
);

adminRouter.delete(
    "/users/:id",
    authMiddleware,
    allowOnlyAdmin,
    deleteUser
);

adminRouter.get(
    "/ai-usage",
    authMiddleware,
    allowOnlyAdmin,
    getAiUsage
);

adminRouter.get(
    "/logs",
    authMiddleware,
    allowOnlyAdmin,
    getSystemLogs
);

// ===== Plan management / AI output monitoring =====
adminRouter.get(
    "/plans",
    authMiddleware,
    allowOnlyAdmin,
    getAllPlans
);
adminRouter.get(
    "/plans/:id",
    authMiddleware,
    allowOnlyAdmin,
    getPlanById
);
adminRouter.post(
    "/plans",
    authMiddleware,
    allowOnlyAdmin,
    createPlan
);
adminRouter.patch(
    "/plans/:id",
    authMiddleware,
    allowOnlyAdmin,
    updatePlan
);
adminRouter.delete(
    "/plans/:id",
    authMiddleware,
    allowOnlyAdmin,
    deletePlan
);
adminRouter.post(
    "/plans/:id/assign",
    authMiddleware,
    allowOnlyAdmin,
    assignPlan
);

// ===== Chatbot monitoring / moderation =====
adminRouter.get(
    "/chats",
    authMiddleware,
    allowOnlyAdmin,
    getAllChats
);
adminRouter.get(
    "/chats/:userId",
    authMiddleware,
    allowOnlyAdmin,
    getUserChats
);
adminRouter.patch(
    "/chats/:id/flag",
    authMiddleware,
    allowOnlyAdmin,
    flagChat
);


module.exports = {adminRouter};
