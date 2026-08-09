const express = require("express");
const aiRouter = express.Router();

const {
    authMiddleware,
    allowOnlyUser
} = require("../middleware/authMiddleware");

const {
    generatePlan,
    chatWithAI,
    getChatHistory,
} = require("../controllers/aiController");


aiRouter.post(
    "/generate-plan",
    authMiddleware,
    allowOnlyUser,
    generatePlan
);
aiRouter.post(
    "/chat",
    authMiddleware,
    allowOnlyUser,
    chatWithAI
);
aiRouter.get(
    "/chat-history",
    authMiddleware,
    allowOnlyUser,
    getChatHistory
);
module.exports = {aiRouter};