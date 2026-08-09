const {groq} = require("../config/groq");
const { userModel } = require("../models/user");
const { planModel } = require("../models/plan");
const { chatModel } = require("../models/chat");
const { logAiUsage, logSystemAction } = require("../services/logger");
const { generateChatResponse, ChatServiceError } = require("../services/aiChatService");
exports.generatePlan = async (req, res) => {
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

 const prompt = `
Create a personalized fitness and nutrition plan for this user.

User information:

Age: ${user.age}
Gender: ${user.gender}
Height: ${user.height} cm
Weight: ${user.weight} kg
Goal: ${user.goal}
Allergies: ${user.allergies?.join(", ") || "None"}
Workout type: ${user.workoutType}

Return a JSON object with EXACTLY these keys:

{
  "daily_calorie_target": number,
  "macronutrients": {
    "protein_g": number,
    "carbs_g": number,
    "fat_g": number
  },
  "daily_diet_plan": {
    "breakfast": string,
    "snack1": string,
    "lunch": string,
    "snack2": string,
    "dinner": string
  },
  "weekly_workout_plan": {
    "Monday": string,
    "Tuesday": string,
    "Wednesday": string,
    "Thursday": string,
    "Friday": string,
    "Saturday": string,
    "Sunday": string
  }
}

Rules:
- Return ONLY JSON.
- Never use markdown.
- Never use code fences.
- Never add explanations.
- Never recommend foods listed in the allergies.
- Adapt exercises to the selected workout type.
`;

        const completion = await groq.chat.completions.create({
            model: "openai/gpt-oss-20b",
            messages: [
                {
    role: "system",
    content: `You are a fitness and nutrition planning assistant.
You MUST return ONLY valid JSON.
Do not use markdown.Do not add explanations before or after the JSON.`
},
                {
                    role: "user",
                    content: prompt
                }
            ],
            temperature: 0.3,
              response_format: {
            type: "json_object"
    }
        });
       console.log(completion)
        let aiResponse =
            completion.choices[0].message.content;


const plan = JSON.parse(aiResponse);
console.log(plan)
const savedPlan = await planModel.create({
    userId: userId,

    calories: plan.daily_calorie_target,

    macros: {
        protein: plan.macronutrients.protein_g,
        carbs: plan.macronutrients.carbs_g,
        fats: plan.macronutrients.fat_g
    },

    diet: [
        {
            meal: "Breakfast",
            foods: [plan.daily_diet_plan.breakfast]
        },
        {
            meal: "Snack 1",
            foods: [plan.daily_diet_plan.snack1]
        },
        {
            meal: "Lunch",
            foods: [plan.daily_diet_plan.lunch]
        },
        {
            meal: "Snack 2",
            foods: [plan.daily_diet_plan.snack2]
        },
        {
            meal: "Dinner",
            foods: [plan.daily_diet_plan.dinner]
        }
    ],

    workout: Object.entries(plan.weekly_workout_plan).map(
        ([day, exercises]) => ({
            day,
            exercises: [
                {
                    name: exercises,
                    sets: 0,
                    reps: 0
                }
            ]
        })
    )
});
      await logAiUsage(userId, "plan-generation", "success");
      await logSystemAction(userId, "AI plan generated", "User generated a new AI fitness/diet plan", user.role);

      return res.status(201).json({
    message: "AI plan generated and saved successfully",
    plan: savedPlan
});

    } catch (err) {

        console.log(err);

        await logAiUsage(req.user?.id, "plan-generation", "failure");

        return res.status(500).json({
            message: "AI generation failed",
            error: err.message
        });
    }
};


exports.chatWithAI = async (req, res) => {
    try {

        const userId = req.user.id;

        const { message } = req.body;

        const chat = await generateChatResponse(userId, message);

        return res.status(200).json({
    message: "AI response generated successfully",
    chat
});
    } catch (err) {

        console.log(err);

        if (err instanceof ChatServiceError) {
            return res.status(err.statusCode).json({
                message: err.message
            });
        }

        return res.status(500).json({
            message: "AI chat failed",
            error: err.message
        });
    }
};

exports.getChatHistory = async (req, res) => {
    try {
        const userId = req.user.id;

        const chats = await chatModel
            .find({ userId })
            .sort({ createdAt: 1 });

        return res.status(200).json({
            message: "Chat history fetched successfully",
            chats
        });

    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err.message
        });
    }
};



exports.moderateImage = async (imageUrl) => {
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

        return JSON.parse(result);

    } catch (err) {
        console.log("Image moderation error:", err);
        return null;
    }
};

// exports.testModeration = async (req, res) => {
//     try {

//         const { imageUrl } = req.body;

//         if (!imageUrl) {
//             return res.status(400).json({
//                 message: "Image URL is required"
//             });
//         }

//         const result = await moderateImage(imageUrl);

//         if (!result) {
//             return res.status(500).json({
//                 message: "Moderation failed"
//             });
//         }

//         return res.status(200).json({
//             message: "Image moderated successfully",
//             result
//         });

//     } catch (err) {
//         return res.status(500).json({
//             message: "Internal server error",
//             error: err.message
//         });
//     }
// };