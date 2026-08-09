const express = require('express')
const mainRouter = express.Router();
const { authRouter } = require('./authRouter')
const { authMiddleware, allowOnlyUser } = require('../middleware/authMiddleware');
const {adminRouter} = require('./adminRouter')
const {userRouter} = require('./userRouter');
const { aiRouter } = require('./aiRouter');

mainRouter.use("/auth",authRouter)
mainRouter.use("/admin",adminRouter)
mainRouter.use("/user",userRouter)
mainRouter.use("/ai",aiRouter)
module.exports = {mainRouter}