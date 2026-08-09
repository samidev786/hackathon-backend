const express = require('express')
const http = require('http')
const app = express();
const port = 8000;
const {mainRouter} = require('./routers/mainRouter')
const {connectMongo} = require('./config/mongo-config')
require('dotenv').config()

const cors = require('cors')
app.use(cors())
app.use(express.json());
app.use("/",mainRouter)
connectMongo();

// Socket.IO needs a raw HTTP server (not just the Express app) to attach to.
const server = http.createServer(app);
const {initSocket} = require('./services/socket')
initSocket(server);

server.listen(port,()=>{
console.log(`backend running on port ${port}`);
})
