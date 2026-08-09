const express = require('express')
const authRouter = express.Router();
const {authMiddleware,allowOnlyUser,allowOnlyAdmin} = require('../middleware/authMiddleware')
const {signup, verifyOTP, login, forgotPassword, resetPassword} = require('../controllers/authController')

authRouter.post("/signup",signup)
authRouter.post("/verify-otp",verifyOTP)
authRouter.post("/login",login)
authRouter.post("/forgot-password",forgotPassword)
authRouter.post("/reset-password",resetPassword)
authRouter.get(
    "/test-auth",
    authMiddleware,
     allowOnlyUser,
    (req, res) => {
        res.json({
            message: "Authentication successful",
            user: req.user
        });
    }
);
authRouter.get(
    "/test-user",
    authMiddleware,
    allowOnlyAdmin,
    (req, res) => {
        res.json({
            message: "User route accessed successfully"
        });
    }
);
module.exports = { authRouter }