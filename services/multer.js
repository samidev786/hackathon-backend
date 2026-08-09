const multer = require("multer");
const cloudinary = require("cloudinary").v2;
cloudinary.config({
  cloud_name: process.env.CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const uploadImage = async (filePath) => {
    try {
        const response = await cloudinary.uploader.upload(filePath);

        return {
            url: response.secure_url,
            public_id: response.public_id
        };

    } catch (err) {
        console.log(err);
        return null;
    }
};


const storage = multer.diskStorage({
    destination: "assets/images/",
    filename: (req, file, cb) => {
        cb(null, Date.now() + "-" + file.originalname);
    }
});

const multerHandler = multer({
    storage: storage
});

// local directory project folder path
// const multerHandler = multer({ dest: "assets/images/" });
module.exports = { multerHandler, uploadImage };
