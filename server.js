require('dotenv').config();
const path = require('path');
require('./src/helpers/logger')
const express = require('express');
const cookieParser = require('cookie-parser');
const app = express();
app.use(express.json());
app.use(cookieParser());

const { Users } = require('./src/controllers/userController');
const { Auth } = require('./src/controllers/authController');
const authenticateToken = require('./src/middlewares/auth');
const rootUserCheck = require('./src/middlewares/tracer');
const { Ministeries } = require('./src/controllers/ministeryController');
const { Rooms } = require('./src/controllers/roomController');
const { Dashboards } = require('./src/controllers/dashboardController');
const { Reservations } = require('./src/controllers/reservationController');
const { Departments } = require('./src/controllers/departmentController');
const { Session, Sessions } = require('./src/controllers/sessionController');

// *********** DASHBOARD ROUTES ******************
app.get('/dashboard/controller', rootUserCheck,authenticateToken, Dashboards.constroller); //dashboard controller user

// ************** USER ROUTES ********************
app.post('/users/create', rootUserCheck,authenticateToken, Users.create); //create account
app.get('/users/list', rootUserCheck,authenticateToken, Users.list);
app.post('/users/update', rootUserCheck, authenticateToken, Users.update);
app.post('/users/disable', rootUserCheck, authenticateToken, Users.disable);

// ************** OTHERS ROUTES ******************
app.post('/reservations/create', rootUserCheck,authenticateToken, Reservations.create);
app.get('/reservations/list', rootUserCheck,authenticateToken, Reservations.list);
app.get('/reservations/my_list', rootUserCheck,authenticateToken, Reservations.my_list);
app.post('/reservations/validate', rootUserCheck,authenticateToken, Reservations.validate); //validate reservation
app.post('/reservations/reject', rootUserCheck,authenticateToken, Reservations.reject); //reject reservation
app.post('/reservations/cancel', rootUserCheck,authenticateToken, Reservations.cancel); // //cancel reservation
app.post('/reservations/request_modification', rootUserCheck,authenticateToken, Reservations.request_modification); // //cancel reservation

// ************** MINISTERY ROUTES ********************
app.get('/ministeries/list', rootUserCheck,authenticateToken, Ministeries.list); //
app.get('/ministeries/departments/:ministery_id', rootUserCheck,authenticateToken, Ministeries.departments); //
app.post('/ministeries/create', rootUserCheck,authenticateToken, Ministeries.create); //create ministery

// ************** DEPARTEMENT ROUTES ********************
app.get('/departments/list', rootUserCheck,authenticateToken, Departments.list);

// ************** ROOM ROUTES ********************
app.post('/rooms/create', rootUserCheck,authenticateToken, Rooms.create); //create room
app.get('/rooms/list', rootUserCheck,authenticateToken, Rooms.list); //dashboard controller user
app.post('/rooms/update', rootUserCheck, authenticateToken, Rooms.update);
app.post('/rooms/disable', rootUserCheck, authenticateToken, Rooms.disable);

// ************** SESSION ROUTES ********************
app.get('/sessions/list', rootUserCheck,authenticateToken, Sessions.list); //dashboard controller user


// ************** AUTH ROUTES ********************  
app.post('/auth/signin',rootUserCheck, Auth.login); //connection
app.post('/auth/refresh_token',rootUserCheck, Auth.refreshToken); //refresh access token
app.post('/auth/signed',rootUserCheck, authenticateToken, Auth.loged); //verify login
app.post('/auth/signout',rootUserCheck, authenticateToken, Auth.logout); //disconnect

app.listen(process.env.APP_PORT, () => {
  console.log(`Server running on ${process.env.APP_HOSTNAME}:${process.env.APP_PORT}`);
});