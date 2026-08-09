let mongoose = require('mongoose')

let schema = new mongoose.Schema({
    name:{
        type:String,
        unique:false,
        required:true
    },
    email:{
        type:String,
        unique:true,
        required:true
    },
    password:{
         type:String,
        required:true
    },
    otp:{
        type:String,
        required:true
    },
    isVerify:{
        type:Boolean,
        default:false
    },
    role:{
        type:String,
        enum:['user','admin'],
        default:"user"
    },
    isActive: {
        type: Boolean,
        default: true
    },
    lastLogin: {
        type: Date,
        default: null
    },
    age: {
    type: Number
},

gender: {
    type: String,
    enum: ["male", "female", "other"]
},

height: {
    type: Number
},

weight: {
    type: Number
},

goal: {
    type: String,
    enum: [
        "weight_loss",
        "weight_gain",
        "muscle",
        "maintenance"
    ]
},

allergies: {
    type: [String],
    default: []
},

workoutType: {
    type: String,
    enum: ["home", "gym"]
},
bodyImages: {
    front: {
        type: String,
        default: null
    },
    back: {
        type: String,
        default: null
    },
    left: {
        type: String,
        default: null
    },
    right: {
        type: String,
        default: null
    }
}
},{
    timestamps:true
})

let userModel = mongoose.model("user",schema)
module.exports = {userModel}
