const express=require("express");
const bcrypt=require("bcryptjs");
const session=require("express-session");
const Database=require("better-sqlite3");
const path=require("path");

const app=express();
const db=new Database(path.join(__dirname,"..","trailbound.db"));

db.pragma("foreign_keys = ON");

db.exec(`
    CREATE TABLE IF NOT EXISTS users(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trips(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        destination TEXT NOT NULL,
        date TEXT NOT NULL,
        duration INTEGER NOT NULL,
        people INTEGER NOT NULL,
        type TEXT NOT NULL,
        items TEXT NOT NULL,
        FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
`);

app.use(express.json());
app.use(session({
    secret:process.env.SESSION_SECRET || "trailbound-local-development-secret",
    resave:false,
    saveUninitialized:false,
    cookie:{
        httpOnly:true,
        sameSite:"lax",
        secure:false,
        maxAge:7*24*60*60*1000
    }
}));

app.use(express.static(__dirname));

function loggedIn(req,res,next){
    if(!req.session.userId){
        return res.status(401).json({message:"Please log in first"});
    }

    next();
}

app.post("/api/signup",async function(req,res){
    var username=req.body.username;
    var email=req.body.email;
    var password=req.body.password;

    if(!username || !email || !password){
        return res.status(400).json({message:"Please fill in all fields"});
    }

    username=username.trim();
    email=email.trim().toLowerCase();

    if(username.length<2){
        return res.status(400).json({message:"Username must be at least 2 characters"});
    }

    if(password.length<6){
        return res.status(400).json({message:"Password must be at least 6 characters"});
    }

    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){
        return res.status(400).json({message:"Please enter a valid email"});
    }

    try{
        var hashedPassword=await bcrypt.hash(password,10);

        var result=db.prepare(`
            INSERT INTO users(username,email,password)
            VALUES(?,?,?)
        `).run(username,email,hashedPassword);

        req.session.userId=result.lastInsertRowid;
        req.session.username=username;

        req.session.save(function(error){
            if(error){
                return res.status(500).json({message:"Could not start your session"});
            }

            res.json({
                message:"Account created successfully",
                username:username
            });
        });
    }
    catch(error){
        if(error.code=="SQLITE_CONSTRAINT_UNIQUE"){
            return res.status(400).json({message:"This email is already registered"});
        }

        console.log(error);
        res.status(500).json({message:"Could not create account"});
    }
});

app.post("/api/login",async function(req,res){
    var email=req.body.email;
    var password=req.body.password;

    if(!email || !password){
        return res.status(400).json({message:"Please enter email and password"});
    }

    email=email.trim().toLowerCase();

    var user=db.prepare(`
        SELECT * FROM users WHERE email=?
    `).get(email);

    if(!user){
        return res.status(400).json({message:"Incorrect email or password"});
    }

    try{
        var passwordMatch=await bcrypt.compare(password,user.password);

        if(!passwordMatch){
            return res.status(400).json({message:"Incorrect email or password"});
        }

        req.session.userId=user.id;
        req.session.username=user.username;

        req.session.save(function(error){
            if(error){
                return res.status(500).json({message:"Login session could not be created"});
            }

            res.json({
                message:"Login successful",
                username:user.username
            });
        });
    }
    catch(error){
        console.log(error);
        res.status(500).json({message:"Login failed"});
    }
});

app.get("/api/me",function(req,res){
    if(!req.session.userId){
        return res.json({loggedIn:false});
    }

    res.json({
        loggedIn:true,
        username:req.session.username
    });
});

app.post("/api/logout",function(req,res){
    req.session.destroy(function(error){
        if(error){
            return res.status(500).json({message:"Logout failed"});
        }

        res.clearCookie("connect.sid");
        res.json({message:"Logged out successfully"});
    });
});

app.get("/api/trips",loggedIn,function(req,res){
    var trips=db.prepare(`
        SELECT * FROM trips WHERE user_id=?
    `).all(req.session.userId);

    trips=trips.map(function(trip){
        trip.items=JSON.parse(trip.items);
        return trip;
    });

    res.json(trips);
});

app.post("/api/trips",loggedIn,function(req,res){
    var trip=req.body;

    if(!trip.name || !trip.destination || !trip.date ||
       !trip.duration || !trip.people || !trip.type){
        return res.status(400).json({message:"Please fill in all trip details"});
    }

    if(!Number.isInteger(Number(trip.duration)) ||
       !Number.isInteger(Number(trip.people)) ||
       Number(trip.duration)<1 ||
       Number(trip.people)<1){
        return res.status(400).json({message:"Invalid duration or number of people"});
    }

    var result=db.prepare(`
        INSERT INTO trips(user_id,name,destination,date,duration,people,type,items)
        VALUES(?,?,?,?,?,?,?,?)
    `).run(
        req.session.userId,
        trip.name.trim(),
        trip.destination.trim(),
        trip.date,
        Number(trip.duration),
        Number(trip.people),
        trip.type,
        JSON.stringify(trip.items||[])
    );

    res.json({id:result.lastInsertRowid});
});

app.put("/api/trips/:id",loggedIn,function(req,res){
    var trip=req.body;

    if(!trip.name || !trip.destination || !trip.date ||
       !trip.duration || !trip.people || !trip.type ||
       !Array.isArray(trip.items)){
        return res.status(400).json({message:"Invalid trip data"});
    }

    var result=db.prepare(`
        UPDATE trips
        SET name=?,destination=?,date=?,duration=?,people=?,type=?,items=?
        WHERE id=? AND user_id=?
    `).run(
        trip.name.trim(),
        trip.destination.trim(),
        trip.date,
        Number(trip.duration),
        Number(trip.people),
        trip.type,
        JSON.stringify(trip.items),
        req.params.id,
        req.session.userId
    );

    if(result.changes==0){
        return res.status(404).json({message:"Trip not found"});
    }

    res.json({message:"Trip updated"});
});

app.delete("/api/trips/:id",loggedIn,function(req,res){
    var result=db.prepare(`
        DELETE FROM trips
        WHERE id=? AND user_id=?
    `).run(req.params.id,req.session.userId);

    if(result.changes==0){
        return res.status(404).json({message:"Trip not found"});
    }

    res.json({message:"Trip deleted"});
});

app.listen(3000,function(){
    console.log("TrailBound running at http://localhost:3000");
});