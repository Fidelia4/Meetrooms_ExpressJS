const jwt = require('jsonwebtoken');
const pool = require('../configs/db');
require('dotenv').config();
const bcrypt=require("bcrypt");
const { generateCountID, ACCESS_TOKEN_DURATION, REFRESH_TOKEN_DURATION, getIpAddress, registerAttemptBlacklistToken, parseUserAgent, getWallet, registerBlacklistToken } = require('../helpers/tools');
const generateJWT = (session_id,type="access",time) => {
    return jwt.sign(
        {ssn:session_id,type},
        process.env.JWT_SECRET,
        { expiresIn: time }
    );
};

exports.Auth={
    login : async (req, res) => {
        const { matricule, password } = req.body;
        try{
            if(!matricule || !password) throw new Error("Credentials incorrects");
            const account=(await pool.query(`
                SELECT
                acc.*, min.name as ministery, dep.name as department_name, rol.name as role_name
                FROM
                    users as acc
                INNER JOIN
                    roles as rol ON acc.role_id=rol.id
                LEFT JOIN
                    ministeries as min ON acc.ministery_id=min.id
                LEFT JOIN
                    departments as dep ON acc.department_id=dep.id
                    WHERE
                    matricule=$1 OR (role_id=1 AND email IS NOT NULL AND email=$1)
                LIMIT 1
            `,[matricule])).rows[0] || null;
            if(!account) throw new Error("Credentials incorrects");
            else if(account && (!account?.password || !(await bcrypt.compare(password, account?.password))))throw new Error("Credentials incorrects");
            const asynchronousData={
                session_id:null,
                accessToken:null,
                refreshToken:null,
                result:null
            }
            asynchronousData.refreshToken = generateJWT(asynchronousData.session_id,"refresh",(REFRESH_TOKEN_DURATION/60/100)+"m")
            try{
                await pool.query('BEGIN');
                await pool.query(`UPDATE connexions SET closed_at=NOW() WHERE user_id=$1`,[account.id]);
                asynchronousData.result=(await pool.query(
                    `INSERT INTO connexions (refresh_token, user_id, token_expires_at)
                    VALUES ($1, $2, now() + interval '${ACCESS_TOKEN_DURATION/60/1000} minutes') RETURNING id`,
                    [asynchronousData.refreshToken,account.id]
                )) || null;
            }catch(e){throw new Error(e.message||"Erreur d'enregistrement de la session")} 
            if(asynchronousData.result.rowCount){
                try{
                    asynchronousData.accessToken = generateJWT(asynchronousData.result.rows[0].id,"access",(ACCESS_TOKEN_DURATION/60/100)+"m")
                    res.cookie('refreshToken', asynchronousData.refreshToken, {
                        httpOnly: true,
                        secure: process.env.NODE_ENV === 'production',
                        sameSite: 'Strict',
                        path: '/auth/refresh_token',
                        maxAge: REFRESH_TOKEN_DURATION,
                    });
                    await pool.query('COMMIT');
                    return res.status(200).json({ success:true,data:{
                        id:account?.id,
                        firstname:account?.firstname,
                        lastname:account?.lastname,
                        email:account?.email,
                        matricule:account?.matricule,
                        phone:account?.phone,
                        post:account?.post,
                        ministery:account.ministery_id?{id:account.ministery_id,name:account?.ministery}:null,
                        department:account.department_id?{id:account.department_id,name:account?.department}:null,
                        role:{id:account.role_id,name:account?.role_name},
                        session_id:account.session_id,
                        accessToken:asynchronousData.accessToken
                    }});
                }catch(e){
                    throw new Error(e.message)
                }
            }
            throw new Error("Erreur de création de la session");
        }catch(error){
            console.log(error);
            await pool.query("ROLLBACK");
            return res.status(400).json({success:false,message: error.message||"Internal server error"});
        }
    },    
    loged : async (req, res) => {
        let account=req.user
        try{
            account=(await pool.query(`
                SELECT
                acc.*, min.name as ministery, dep.name as department_name, rol.name as role_name
                FROM
                    users as acc
                INNER JOIN
                    roles as rol ON acc.role_id=rol.id
                LEFT JOIN
                    ministeries as min ON acc.ministery_id=min.id
                LEFT JOIN
                    departments as dep ON acc.department_id=dep.id
                    WHERE
                    acc.id=$1
                LIMIT 1
            `,[account.id])).rows[0] || null;
            if(!account) throw new Error("Unauthorization");
            return res.status(200).json({ success:true,data:{
                id:account?.id,
                firstname:account?.firstname,
                lastname:account?.lastname,
                email:account?.email,
                matricule:account?.matricule,
                phone:account?.phone,
                post:account?.post,
                ministery:account.ministery_id?{id:account.ministery_id,name:account?.ministery}:null,
                department:account.department_id?{id:account.department_id,name:account?.department}:null,
                role:{id:account.role_id,name:account?.role_name},
                session_id:account.session_id
            }});
        }catch(error){
            return res.status(401).json({success:false,message: error.message||"Unauthorization"});
        }
    },    
    refreshToken : async (req, res) => {
        const { refreshToken } = req.cookies;
        try{
            if (!refreshToken){
                throw new Error("Unauthorized");
            }
            jwt.verify(refreshToken, process.env.JWT_SECRET, async (err, tokenData) => {
                await pool.query("BEGIN");
                if (err){
                    if (err.name === 'TokenExpiredError') throw new Error("Expired token");
                    else if (err.name === 'JsonWebTokenError') throw new Error("Invalid token");
                    else if (err.name === 'NotBeforeError') throw new Error("Invalid lifetime token");
                }else{
                    if(tokenData?.type!=="refresh") throw new Error("Refresh token required");
                    else if(!tokenData?.ssn) throw new Error("Refresh Token needed");
                    else if(new Date(tokenData.exp*1000)<=new Date()) throw new Error("Expired token");
                    let session=failed.code==null?(await pool.query('SELECT * FROM sessions WHERE id=$1 LIMIT 1',[tokenData?.ssn])).rows[0] || null:null;
                    if(!session) throw new Error("Unauthorized");
                    else if(session && !session?.refresh_token) throw new Error("Equivalent refresh token not found");
                    else if(session && session?.refresh_token!==refreshToken) throw new Error("Equivalent refresh token not found");
                    else if(session && (session?.closed_at)) throw new Error("Session closed");
                    else if(session && new Date(session?.token_expires_at)<=new Date()) throw new Error("Equivalent refresh token is expired");
                    let account=(await pool.query('SELECT * FROM accounts WHERE id=$1 LIMIT 1',[session?.user_id])).rows[0]||null;
                    if(account){
                        const newRefreshToken = generateJWT(session.id,"refresh",(ACCESS_TOKEN_DURATION/60/100)+"m");
                        const accessToken = generateJWT(session.id,"access",(REFRESH_TOKEN_DURATION/60/100)+"m");
                        await pool.query(
                            `UPDATE sessions SET refresh_token=$2, token_expires_at=NOW() + '${REFRESH_TOKEN_DURATION/60/100} minutes' WHERE id=$1`,
                            [session.id, newRefreshToken]
                        );
                        res.cookie('refreshToken', newRefreshToken, {
                            httpOnly: true,
                            secure: process.env.NODE_ENV === 'production',
                            sameSite: 'Strict',
                            path: '/auth/refresh_token',
                            maxAge: ACCESS_TOKEN_DURATION,
                        });
                        await pool.query("COMMIT");
                        return res.status(200).json({ success:true,data: {accessToken}, code:"YDA-00000" });
                    }
                }
                throw new Error("Server custom error");
            });
        }catch(error){
            await pool.query("ROLLBACK");
            return res.status(400).json({success:false,message: error.message||"Internal server error"});
        }
    },    
    logout : async (req, res) => {
        try{
            await pool.query("BEGIN");
            await pool.query("UPDATE connexions SET closed_at=NOW() WHERE id = $1", [req.ssn]);
            res.cookie('refreshToken', "", {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'Strict',
                path: '/auth/',
                maxAge: -10,
            });
            await pool.query("COMMIT");
            return res.status(200).json({ success:true,message: "Logout succesful" });
        }catch(error){
            await pool.query("ROLLBACK");
            return res.status(400).json({success:false,message: error.message || "Internal server error"});
        }
    }
}