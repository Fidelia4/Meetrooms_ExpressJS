const path = require('path');
const fs = require('fs');
const pool = require('../configs/db');
const { generateCountID } = require('../helpers/tools');

exports.Sessions={
    list : async (req, res) => {
        const account = req.user;
        let failed={errors:"",message:"",code:null, statusCode:400,catched:null}
        const {page}=req.query
        const pages={
            current:Number(page)||1,
            itemsPerPage:25
        }
        try{
            const asynchronousData={
                traces:null,
                traces_id:null,
                list_total:null,
                list:null,
                filters:{origins:[],destinations:[]}
            }
            if(isNaN(pages.current)){
                failed.code=failed.code??"YDA-10A01"
                failed.message=failed.message?failed.message:"Error: deposits bank count"
                failed.catched=failed.catched??new Error(failed.message);
            }else if(isNaN(pages.itemsPerPage)){
                failed.code=failed.code??"YDA-10A02"
                failed.message=failed.message?failed.message:"Error: deposits bank count"
                failed.catched=failed.catched??new Error(failed.message);
            }
            try{
                asynchronousData.list_total=req.uniqueValue?1:(await pool.query(`
                    SELECT COUNT(*) as total FROM sessions WHERE trace_id IN (SELECT id FROM traces WHERE account_id=$1)
                `,[account.id])).rows[0]?.total || null;
                if(asynchronousData.list_total!==null){
                    pages.total=Math.ceil(asynchronousData.list_total/pages.itemsPerPage)
                }
            }catch(e){
                failed.code=failed.code??"YDA-10A03"
                failed.message=failed.message?failed.message:"Error: deposits bank count"
                failed.catched=failed.catched??e;
            }
            try{
                if(req.uniqueValue){
                    asynchronousData.list = (await pool.query(`
                        SELECT ssn.id,sst.id as status_id,ssn.last_activity, ssn.created_at, tra.ip, 
                        cty.name as country_name, sst.name as status_name, tra.country_id
                        FROM sessions as ssn INNER JOIN traces as tra ON ssn.trace_id=tra.id 
                        LEFT JOIN session_statuses as sst ON ssn.session_status_id=sst.id 
                        LEFT JOIN countries as cty ON tra.country_id=cty.id
                        WHERE tra.account_id=$1 AND ssn.id=$2 LIMIT 1`,[account.id,req.uniqueValue])).rows;
                }else{
                    asynchronousData.list = (await pool.query(`
                        SELECT ssn.id,sst.id as status_id,ssn.last_activity, ssn.created_at, tra.ip, 
                        cty.name as country_name, sst.name as status_name, tra.country_id
                        FROM sessions as ssn INNER JOIN traces as tra ON ssn.trace_id=tra.id 
                        LEFT JOIN session_statuses as sst ON ssn.session_status_id=sst.id 
                        LEFT JOIN countries as cty ON tra.country_id=cty.id
                        -- LEFT JOIN browsers ON tra.browser_id=browsers.id
                        -- LEFT JOIN os ON tra.os_id=os.id
                        -- LEFT JOIN devices ON tra.device_id=devices.id
                        -- LEFT JOIN platforms ON tra.platform_id=platforms.id
                        WHERE trace_id IN (SELECT id FROM traces WHERE account_id=$1) ORDER BY last_activity DESC LIMIT $2 OFFSET $3`,[account.id,pages.itemsPerPage,(pages.current - 1) * pages.itemsPerPage])).rows;
                }
            }catch(e){
                failed.catched=failed.catched??e;
                failed.code=failed.code??"YDA-10A04"
                failed.message=failed.message?failed.message:"Retrieving sessions list error"
            }
            try{
                asynchronousData.list=asynchronousData.list.map(item=>{
                    item.created_at=(item?.created_at.toISOString().split('.')[0]).replace("T",' ');
                    item.last_activity=(item?.last_activity.toISOString().split('.')[0]).replace("T",' ');
                    const file=path.join(process.cwd(), 'public/assets/imgs/flags', item.country_id?.toLowerCase()+'.svg')
                    return {
                        id:item.id,
                        created_at:item.created_at,
                        last_activity:item.last_activity,
                        ip:item.ip,
                        country:{
                            id:item.country_id,
                            name:item.country_name,
                            flag:item.country_id && fs.existsSync(file)?process.env.APP_HOSTNAME+(process.env.APP_PORT?':'+process.env.APP_PORT:'')+'/flags/'+item.country_id?.toLowerCase()+'.svg':null,
                        },
                        status:{
                            id:item.status_id,
                            name:item.status_name
                        }

                    }
                })
            }catch(e){
                failed.catched=failed.catched??e;
                failed.code=failed.code??"YDA-10A05"
                failed.message=failed.message?failed.message:"Retrieving sessions list error"
            }
            if(!failed.catched){
                let data={
                    total:asynchronousData.list_total,
                    pages,
                    filters:asynchronousData.filters,
                    showing:{start:(pages.current-1)*pages.itemsPerPage+1,end:asynchronousData.list_total>=pages.itemsPerPage?pages.current*pages.itemsPerPage:asynchronousData.list_total,total:asynchronousData.list_total},
                    list:asynchronousData.list
                }
                try{
                    return req.dataOnly?{ success:true,data, code:"YDA-00000" }:res.status(200).json({ success:true,data, code:"YDA-00000" })
                }catch(e){
                    failed.code=failed.code??"YDA-10A06"
                    failed.message=failed.message?failed.message:"Error: deposits bank count"
                    failed.catched=failed.catched??e;
                }
            }
            throw failed.catched;
        }catch(error){
            console.log(error)
            return res.status(failed.statusCode).json({ success:false,message:failed.message||"Data retrieve error", code:failed.code });
        }
    },
    item : async (req, res) => {
        const { id } = req.params
        const account=req.user;
        // const { preview } = req.query
        let failed={errors:"",message:"",code:null, statusCode:400,catched:null}
        try{
            const asynchronousData={
                session:null
            }
            console.log(id)
            if(!id){
                failed.message=failed.message?failed.message:"Session ID param is required";
                failed.code=failed.code??"YDA-11A01";
                failed.catched=failed.catched??new Error(failed.message);
            }
            try{
                asynchronousData.session = (await pool.query(`
                    SELECT ssn.id,ssn.session_status_id as status_id,ssn.last_activity,ssn.closed_at, tra.ip,tra.account_id, 
                    cty.name as country, sst.name as status, devices.name as device,
                    browsers.name as browser, tra.browser_version,
                    os.name as os, tra.os_version,
                    platforms.type as platform_type,platforms.version as platform_version
                    FROM sessions as ssn INNER JOIN traces as tra ON ssn.trace_id=tra.id 
                    LEFT JOIN session_statuses as sst ON ssn.session_status_id=sst.id 
                    LEFT JOIN countries as cty ON tra.country_id=cty.id
                    LEFT JOIN browsers ON tra.browser_id=browsers.id
                    LEFT JOIN os ON tra.os_id=os.id
                    LEFT JOIN devices ON tra.device_id=devices.id
                    LEFT JOIN platforms ON tra.platform_id=platforms.id
                    WHERE ssn.id = $1`,[id])).rows[0] || null;
            }catch(e){
                failed.code=failed.code??"YDA-11A02";
                failed.catched=failed.catched??e;
                failed.message=failed.message?failed.message:"Retrieveing session data error";
            }
            if(asynchronousData.session && asynchronousData.session?.account_id!==account.id){
                failed.code=failed.code??"YDA-11A03";
                failed.message=failed.message?failed.message:"Session ID is for another user";
                failed.catched=failed.catched??new Error(failed.message);
            }else if(!asynchronousData.session){
                failed.code=failed.code??"YDA-11A04";
                failed.message=failed.message?failed.message:"Session no found";
                failed.catched=failed.catched??new Error(failed.message);
            }
            console.log(failed)
            if(!failed.catched){
                try{ return res.status(200).json({ success:true,data:asynchronousData.result, code:"YDA-00000" });}
                catch(e){
                    failed.code=failed.code??"YDA-11A05";
                    failed.catched=failed.catched??e;
                    failed.message=failed.message?failed.message:"Returning data error";
                }
            }
            throw failed.catched;
        }catch(e){
            console.log(e)
            return res.status(failed.statusCode).json({ success:false,message:failed.message, code:failed.code });
        }
    },
    revoke : async (req, res) => {
        const { id } = req.params
        const account=req.user;
        // const { preview } = req.query
        let failed={errors:"",message:"",code:null, statusCode:400,catched:null}
        try{
            const asynchronousData={
                session:null
            }
            if(!id){
                failed.message=failed.message?failed.message:"Session ID param is required";
                failed.code=failed.code??"YDA-12A01";
                failed.catched=failed.catched??new Error(failed.message);
            }else if(account.session_id===id){
                failed.message=failed.message?failed.message:"You can't revoke this session";
                failed.code=failed.code??"YDA-12A02";
                failed.catched=failed.catched??new Error(failed.message);
            }
            try{
                asynchronousData.session = (await pool.query(`
                    SELECT trc.account_id,tokenization_access,refresh_token FROM sessions as ssn INNER JOIN traces as trc ON ssn.trace_id=trc.id WHERE session_status_id='SSTS-00001' AND ssn.id = $1
                `,[id])).rows[0] || null;
            }catch(e){
                failed.code=failed.code??"YDA-12A03";
                failed.catched=failed.catched??e;
                failed.message=failed.message?failed.message:"Retrieveing session data error";
            }
            if(asynchronousData.session && asynchronousData.session?.account_id!==account.id){
                failed.code=failed.code??"YDA-12A04";
                failed.catched=failed.catched??e;
                failed.catched=failed.catched??new Error(failed.message);
            }else if(!asynchronousData.session){
                failed.code=failed.code??"YDA-12A05";
                failed.message=failed.message?failed.message:"Session no found";
                failed.catched=failed.catched??new Error(failed.message);
            }
            await pool.query("BEGIN");
            if(!failed.catched){
                try{
                    const result = (await pool.query(`
                        UPDATE sessions SET session_status_id='SSTS-00003', closed_at=NOW() WHERE id = $1`,[id])) || null;
                        if(!result || result.rowCount==0){
                            failed.code=failed.code??"YDA-12A06";
                            failed.message=failed.message?failed.message:"Revoked session error";
                            failed.catched=failed.catched??new Error(failed.message);
                        }
                }catch(e){
                    failed.code=failed.code??"YDA-12A07";
                    failed.catched=failed.catched??e;
                    failed.message=failed.message?failed.message:"Revoked session error";
                }
                try{
                    const result = (await pool.query(`
                        INSERT INTO blacklist_tokens (id,session_id,token,type,revoked_at) VALUES ($1,$2,$3,'ACCESS',NOW()), ($4,$2,$5,'REFRESH',NOW())`,
                        [await generateCountID('BTID','blacklist_tokens'),id,asynchronousData.session?.tokenization_access,await generateCountID('BTID','blacklist_tokens',"0"),asynchronousData.session?.refresh_token])) || null;
                    if(!result ||result.rowCount>0){
                        await pool.query("COMMIT");
                    }else{
                        failed.code=failed.code??"YDA-12A08";
                        failed.message=failed.message?failed.message:"Blacklist token error";
                        failed.catched=failed.catched??new Error(failed.message);
                    }
                }catch(e){
                    failed.code=failed.code??"YDA-12A09";
                    failed.catched=failed.catched??e;
                    failed.message=failed.message?failed.message:"Revoked session error";
                }
            }
            if(!failed.catched){
                try{
                    return res.status(200).json({ success:true,message:"La sesion ha sido revocada",id:id, code:"YDA-00000" });
                }catch(e){
                    failed.code=failed.code??"YDA-12A10";
                    failed.catched=failed.catched??e;
                    failed.message=failed.message?failed.message:"Returning data error";
                }
            }
            throw failed.catched;
        }catch(e){
            await pool.query("BEGIN");
            console.log(e)
            return res.status(failed.statusCode).json({ success:false,message:failed.message,id:id, code:failed.code });
        }
    },
    list_updated : async (req, res) => {
        const account = req.user;
        let failed={errors:"",message:"",code:null, statusCode:400,catched:null}
        const { id } = req.params
        
        try{
            const asynchronousData={
                session:null
            }
            if(!id){
                failed.message=failed.message?failed.message:"Session sss ID param is required";
                failed.code=failed.code??"YDA-13A01";
                failed.catched=failed.catched??new Error(failed.message);
            }
            if(!failed.catched){
                req.dataOnly=true;
                req.uniqueValue=id;
                try{
                    asynchronousData.session=(await this.Sessions.list(req,res))?.data?.list[0] || null;
                    if(!asynchronousData.session || asynchronousData.session?.length){
                        failed.message=failed.message?failed.message:"No se ha recuperado la session";
                        failed.code=failed.code??"YDA-13A02";
                        failed.catched=failed.catched??new Error(failed.message);
                    }
                }catch(e){
                    failed.message=failed.message?failed.message:"No se ha recuperado la session";
                    failed.code=failed.code??"YDA-13A03";
                    failed.catched=failed.catched??e;
                }
            }
            if(!failed.catched){
                try{
                    return res.status(200).json({ success:true,data:asynchronousData.session, code:"YDA-00000" })
                }catch(e){
                    failed.code=failed.code??"YDA-13A04"
                    failed.message=failed.message?failed.message:"Returning data error"
                    failed.catched=failed.catched??e;
                }
            }
            throw failed.catched;
        }catch(error){
            console.log(error)
            return res.status(failed.statusCode).json({ success:false,message:failed.message||"Data retrieve error", code:failed.code });
        }
    },
}
