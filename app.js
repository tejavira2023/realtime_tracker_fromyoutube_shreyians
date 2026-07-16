const express = require("express");
const app = express();
const path = require("path"); 

const http= require("http");

const socketio =require("socket.io");
const server=http.createServer(app);
const io = socketio(server);

// store last-known locations for connected clients
const locations = {};

app.set("view engine", "ejs");
app.use(express.static(path.join(__dirname, "public")));

io.on("connection", function (socket){
    console.log("socket connected", socket.id);

    // send current known locations to the newly connected client
    socket.emit("current-locations", locations);

    socket.on("send-Location", function (data){
        console.log("received send-Location from", socket.id, data);
        // save last-known location and broadcast
        locations[socket.id] = data;
        io.emit("recieve-location", {id: socket.id, ...data});
    });

    socket.on("disconnect", function (){
        // remove from stored locations and notify clients
        delete locations[socket.id];
        io.emit("user-disconnected", socket.id);
    });
});


app.get("/",function (req, res){
    res.render("index");
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});