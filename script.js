var trips=[];
var currentTripIndex=-1;
var signupMode=false;
var username="";

var today=new Date();
var todayDate=today.getFullYear()+"-"+String(today.getMonth()+1).padStart(2,"0")+"-"+String(today.getDate()).padStart(2,"0");

document.getElementById("startDate").min=todayDate;

async function api(url,options={}){
    var response=await fetch(url,{
        ...options,
        credentials:"same-origin",
        headers:{
            "Content-Type":"application/json",
            ...(options.headers||{})
        }
    });

    var data=await response.json();

    if(!response.ok){
        throw new Error(data.message||"Something went wrong");
    }

    return data;
}

document.getElementById("authForm").addEventListener("submit",function(event){
    event.preventDefault();
    authenticate();
});

document.getElementById("switchButton").addEventListener("click",switchAuth);

function switchAuth(){
    signupMode=!signupMode;

    document.getElementById("authTitle").innerText=signupMode?"Sign Up":"Login";
    document.getElementById("authButton").innerText=signupMode?"Create Account":"Login";
    document.getElementById("signupFields").classList.toggle("hidden",!signupMode);

    document.getElementById("username").required=signupMode;

    document.getElementById("authPassword").autocomplete=signupMode?"new-password":"current-password";

    document.getElementById("switchButton").innerText=signupMode?
        "Login":"Sign Up";

    document.getElementById("authSwitch").firstChild.textContent=signupMode?
        "Already have an account? ":"Don't have an account? ";

    document.getElementById("authMessage").innerText="";
    document.getElementById("authForm").reset();
}

async function authenticate(){
    var email=document.getElementById("authEmail").value.trim();
    var password=document.getElementById("authPassword").value;
    var name=document.getElementById("username").value.trim();
    var authButton=document.getElementById("authButton");
    var authMessage=document.getElementById("authMessage");

    authMessage.innerText="";

    if(email=="" || password==""){
        authMessage.innerText="Please enter your email and password";
        return;
    }

    if(signupMode && name==""){
        authMessage.innerText="Please enter a username";
        return;
    }

    if(signupMode && password.length<6){
        authMessage.innerText="Password must be at least 6 characters";
        return;
    }

    var endpoint=signupMode?"/api/signup":"/api/login";

    var data={
        email:email,
        password:password
    };

    if(signupMode){
        data.username=name;
    }

    authButton.disabled=true;
    authButton.innerText="Please wait...";

    try{
        var result=await api(endpoint,{
            method:"POST",
            body:JSON.stringify(data)
        });

        username=result.username;
        await enterWebsite();
    }
    catch(error){
        authMessage.innerText=error.message;
    }
    finally{
        authButton.disabled=false;
        authButton.innerText=signupMode?"Create Account":"Login";
    }
}

async function enterWebsite(){
    document.getElementById("authPage").classList.add("hidden");
    document.getElementById("homePage").classList.remove("hidden");
    document.getElementById("plannerPage").classList.add("hidden");
    document.getElementById("logoutButton").classList.remove("hidden");

    document.getElementById("userWelcome").innerText="Logged in as "+username;

    await loadTrips();
}

async function loadTrips(){
    try{
        trips=await api("/api/trips");
        showTrips();
    }
    catch(error){
        alert("Could not load expeditions: "+error.message);
    }
}

async function checkLogin(){
    try{
        var result=await api("/api/me");

        if(result.loggedIn){
            username=result.username;
            await enterWebsite();
        }
    }
    catch(error){
        console.log("Login check failed:",error);
    }
}

async function logout(){
    try{
        await api("/api/logout",{method:"POST"});

        trips=[];
        currentTripIndex=-1;
        username="";

        document.getElementById("homePage").classList.add("hidden");
        document.getElementById("plannerPage").classList.add("hidden");
        document.getElementById("authPage").classList.remove("hidden");
        document.getElementById("logoutButton").classList.add("hidden");

        document.getElementById("authForm").reset();
        document.getElementById("authMessage").innerText="";

        signupMode=false;
        switchAuth();
        switchAuth();
    }
    catch(error){
        alert(error.message);
    }
}

document.getElementById("logoutButton").addEventListener("click",logout);

function showCreateForm(){
    document.getElementById("createForm").classList.remove("hidden");
}

function hideCreateForm(){
    document.getElementById("createForm").classList.add("hidden");
}

async function createTrip(){
    var name=document.getElementById("tripName").value.trim();
    var destination=document.getElementById("destination").value.trim();
    var date=document.getElementById("startDate").value;
    var people=document.getElementById("people").value;
    var duration=document.getElementById("duration").value;
    var type=document.getElementById("tripType").value;

    if(name=="" || destination=="" || date=="" || duration=="" || people==""){
        alert("Please fill in all details");
        return;
    }

    if(Number(duration)<1 || Number(people)<1){
        alert("Duration and number of people must be at least 1");
        return;
    }

    if(!Number.isInteger(Number(duration)) || !Number.isInteger(Number(people))){
        alert("Duration and number of people must be whole numbers");
        return;
    }

    if(date<todayDate){
        alert("Please select a future date");
        return;
    }

    var packingItems=[
        {name:"Backpack",packed:false},
        {name:"Water Bottle",packed:false},
        {name:"First Aid Kit",packed:false},
        {name:"Flashlight",packed:false},
        {name:"Food",packed:false},
        {name:"Extra clothes",packed:false},
        {name:"Map and Compass",packed:false}
    ];

    var newTrip={
        name:name,
        destination:destination,
        date:date,
        duration:Number(duration),
        people:Number(people),
        type:type,
        items:packingItems
    };

    try{
        await api("/api/trips",{
            method:"POST",
            body:JSON.stringify(newTrip)
        });

        document.getElementById("tripName").value="";
        document.getElementById("destination").value="";
        document.getElementById("startDate").value="";
        document.getElementById("duration").value="";
        document.getElementById("people").value="";

        hideCreateForm();
        await loadTrips();
    }
    catch(error){
        alert("Could not create expedition: "+error.message);
    }
}

function showTrips(){
    var tripList=document.getElementById("tripList");
    tripList.innerHTML="";

    if(trips.length==0){
        tripList.innerHTML="<p>Nothing Planned Yet</p>";
    }

    for(var i=0;i<trips.length;i++){
        var trip=trips[i];

        var tripCard=document.createElement("div");
        tripCard.className="trip-card";

        var heading=document.createElement("h3");
        heading.textContent=trip.destination;
        tripCard.appendChild(heading);

        var dateText=document.createElement("p");
        dateText.textContent=trip.date;
        tripCard.appendChild(dateText);

        var durationText=document.createElement("p");
        durationText.textContent=trip.duration+" days";
        tripCard.appendChild(durationText);

        var peopleText=document.createElement("p");
        peopleText.textContent=trip.people+" people";
        tripCard.appendChild(peopleText);

        var typeText=document.createElement("p");
        typeText.textContent=trip.type;
        tripCard.appendChild(typeText);

        var viewButton=document.createElement("button");
        viewButton.textContent="View";

        viewButton.onclick=function(index){
            return function(){
                openTrip(index);
            };
        }(i);

        tripCard.appendChild(viewButton);
        tripList.appendChild(tripCard);
    }
}

function openTrip(index){
    currentTripIndex=index;

    document.getElementById("homePage").classList.add("hidden");
    document.getElementById("plannerPage").classList.remove("hidden");

    showTripDetails();
    showPackingList();
    calculateSupplies();
}

function showTripDetails(){
    var trip=trips[currentTripIndex];

    document.getElementById("plannerTitle").innerText=trip.name;
    document.getElementById("plannerDestination").innerText=trip.destination;
    document.getElementById("tripDate").innerText="Start Date: "+trip.date;
    document.getElementById("tripDuration").innerText="Duration: "+trip.duration+" days";
    document.getElementById("tripPeople").innerText="People: "+trip.people;
    document.getElementById("tripTypeText").innerText="Expedition Type: "+trip.type;
}

function showPackingList(){
    var trip=trips[currentTripIndex];
    var packingList=document.getElementById("packingList");

    packingList.innerHTML="";

    var packedCount=0;

    for(var i=0;i<trip.items.length;i++){
        var item=trip.items[i];

        if(item.packed==true){
            packedCount++;
        }

        var packingItem=document.createElement("div");
        packingItem.className="packing-item";

        var checkbox=document.createElement("input");
        checkbox.type="checkbox";
        checkbox.id="item"+i;
        checkbox.checked=item.packed;

        checkbox.onchange=function(index){
            return function(){
                toggleItem(index);
            };
        }(i);

        packingItem.appendChild(checkbox);

        var label=document.createElement("label");
        label.htmlFor="item"+i;
        label.textContent=item.name;
        packingItem.appendChild(label);

        packingList.appendChild(packingItem);
    }

    var totalItems=trip.items.length;
    var progress=0;

    if(totalItems>0){
        progress=(packedCount/totalItems)*100;
    }

    document.getElementById("progressBar").style.width=progress+"%";
    document.getElementById("progressText").innerText=packedCount+" out of "+totalItems+" items packed";
}

async function saveCurrentTrip(){
    var trip=trips[currentTripIndex];

    await api("/api/trips/"+trip.id,{
        method:"PUT",
        body:JSON.stringify(trip)
    });
}

async function toggleItem(index){
    var trip=trips[currentTripIndex];

    trip.items[index].packed=!trip.items[index].packed;

    showPackingList();

    try{
        await saveCurrentTrip();
    }
    catch(error){
        alert("Could not save packing progress: "+error.message);
    }
}

async function addItem(){
    var itemName=document.getElementById("extraItem").value;

    if(itemName.trim()==""){
        alert("Please enter an item name.");
        return;
    }

    var trip=trips[currentTripIndex];

    trip.items.push({
        name:itemName.trim(),
        packed:false
    });

    document.getElementById("extraItem").value="";
    showPackingList();

    try{
        await saveCurrentTrip();
    }
    catch(error){
        alert("Could not save item: "+error.message);
    }
}

function calculateSupplies(){
    var trip=trips[currentTripIndex];

    var water=trip.people*trip.duration*3;
    var food=trip.people*trip.duration*3;

    document.getElementById("waterResult").innerText="Water Required: "+water+" litres";
    document.getElementById("foodResult").innerText="Food Required: "+food+" meals";
}

function goHome(){
    document.getElementById("plannerPage").classList.add("hidden");
    document.getElementById("homePage").classList.remove("hidden");

    currentTripIndex=-1;
    showTrips();
}

async function deleteTrip(){
    var answer=confirm("Are you sure?");

    if(answer==true){
        var trip=trips[currentTripIndex];

        try{
            await api("/api/trips/"+trip.id,{
                method:"DELETE"
            });

            currentTripIndex=-1;
            await loadTrips();
            goHome();
        }
        catch(error){
            alert("Could not delete expedition: "+error.message);
        }
    }
}

checkLogin();