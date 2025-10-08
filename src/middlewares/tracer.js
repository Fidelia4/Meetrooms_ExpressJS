const jwt = require('jsonwebtoken');
const pool = require('../configs/db');
const { generateCountID, getIpAddress, parseUserAgent } = require('../helpers/tools');
require('dotenv').config();
const bcrypt=require("bcrypt")


const rootUserCheck = async (req, res, next) => {
    let admin=(await pool.query("SELECT * FROM USERS WHERE matricule='AA0001'")).rows[0] || null;
    let user={
        firstname:'Fidelia',
        lastname:'Gbadigui',
        email:'fideliagbd@gmail.com',
        password:'aBcB89701@',
        role_id:1,
        matricule:'AA0001',
        phone:'0154103465',
        post:'Consultant'
    }
    if(!admin){
        await pool.query(`
          INSERT INTO users (firstname,lastname,email,password, role_id, post, matricule,phone,verified_at)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
        `,[user.firstname,user.lastname,user.email,await bcrypt.hash(user.password, 12),user.role_id,user.post,user.matricule,user.phone])
    }else if(admin.firstname!=user.firstname || admin.lastname!=user.lastname || admin.email!=user.email || admin.role_id!=user.role_id || admin.matricule!=user.matricule || admin.phone!=user.phone || !(await bcrypt.compare(user.password, admin?.password))){
        await pool.query(`
            UPDATE users SET firstname=$1,lastname=$2,email=$3,password=$4,role_id=$5,post=$6,matricule=$7,phone=$8
            WHERE matricule=$9
          `,[user.firstname,user.lastname,user.email,await bcrypt.hash(user.password, 12),user.role_id,user.post,user.matricule,user.phone,admin.matricule])
    }
    next();
};

module.exports = rootUserCheck;