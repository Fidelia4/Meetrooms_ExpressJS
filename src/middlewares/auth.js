require('dotenv').config();
const jwt = require('jsonwebtoken');
const pool = require('../configs/db');
const { getIpAddress, registerAttemptBlacklistToken, registerBlacklistToken } = require('../helpers/tools');
require('dotenv').config();

const authenticateToken = async (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ').length>1 && ["basic","bearer"].indexOf(authHeader.split(' ')[0]?.toLowerCase())>=0 ? authHeader.split(' ')[1]:null;
    try{
        if (!token){
            new Error("Token is required");
        }
        jwt.verify(token, process.env.JWT_SECRET, async (err, tokenData) => {
            await pool.query("BEGIN");
            if (err){
                return res.status(401).json({success:false,message: err.message||"Unauthorization"});
            }else{
                    try{
                        if(tokenData?.type!=="access") throw new new("Unknown token");
                        if(new Date(tokenData.exp*1000)<=new Date()) throw new Error("Unauthorization");
                        let session=(await pool.query('SELECT * FROM connexions WHERE id=$1 LIMIT 1',[tokenData?.ssn])).rows[0] || null;
                        if(!session) throw new Error("Unknown session");
                        if(session?.closed_at || !session?.refresh_token) throw new Error("Equivalent access token not found");
                        let account=(await pool.query('SELECT * FROM users WHERE id=$1 LIMIT 1',[session?.user_id])).rows[0] || null;
                        if(!account) throw new Error("Unauthorization")
                        else{
                            req.user=account;
                            req.ssn=tokenData.ssn;
                            next();
                            return null;
                        }
                    }catch(e){
                        return res.status(401).json({success:false,message: e.message || "Internal server error"});
                    }
                }
        });
    }catch(error){
        console.log(error);
        return res.status(401).json({success:false,message: error.message || "Internal server error"});
    }
};

module.exports = authenticateToken;