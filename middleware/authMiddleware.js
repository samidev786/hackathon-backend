const {userModel} = require('../models/user')
let jwt = require('jsonwebtoken')

exports.authMiddleware = async(req,res,next) =>{
try{
let token = req.headers.authorization?.split(" ")[1];
if(!token){
    return res.status(401).json({
        message:"token not found"
    })
}
let {userId} = jwt.verify(token,process.env.JWT_SECRET)
if(!userId){
    return res.status(400).json({
        message:"invalid token,user id not found"
    })
}
const user =await userModel.findById(userId)
if (!user) {
    return res.status(404).json({
        message: "User not found"
    });
}
if (user.isActive === false) {
    return res.status(403).json({
        message: "Account has been deactivated"
    });
}
let userPayload = {
    role:user.role,
    id:user._id,
}
req.user = userPayload;
next();
}catch(err){
    return res.status(400).json({
        message:"Internal server error!...",
        error:err.message
    })
}
}

exports.allowOnlyAdmin = async (req,res,next) =>{
if(!req.user){
    return res.status(404).json({
        message:"user not found!"
    })
}
if(req.user.role !== "admin"){
    console.log(req.user)
    return res.status(401).json({
        message:"Unauthorize access, Access denied!"
    })
}
next()
}

exports.allowOnlyUser = async (req,res,next) =>{
if(!req.user){
    return res.status(404).json({
        message:"user not found!"
    })
}
if(req.user.role !== "user"){
    console.log(req.user.role)
    return res.status(401).json({
        message:"Unauthorize access, Access denied!"
    })
}
next();
} 
