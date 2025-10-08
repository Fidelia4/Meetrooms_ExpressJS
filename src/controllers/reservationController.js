const pool = require('../configs/db');
const sendMail = require('../services/sendMail');

exports.Reservations={
    create : async (req, res) => {
        const user=req.user
        const {
            date,
            start_at,
            end_at,
            room_id,
            subject,
            inviteds,
        } = req.body;
        try{
        if(user.role_id!=2 && user.role_id!=3){
            throw new Error("Vous n'etes pas autorisé à faire cette action");
        }else if(!date.match(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/) || !start_at.match(/^([01]\d|2[0-3]):([0-5]\d)$/) || !end_at.match(/^([01]\d|2[0-3]):([0-5]\d)$/) || !room_id || !subject || !Array.isArray(inviteds) || inviteds.length==0 
            || (inviteds.length>0 
            && 
            inviteds?.filter(item=>
                item.trim().length>0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item)
            ).length>0
            || inviteds.map(email => email.trim().toLowerCase()).includes(user.email.toLowerCase())
            || new Set(inviteds.map(email => email.trim().length>0 && email.trim().toLowerCase())).size!=inviteds.map(email =>email.trim().length>0 &&  email.trim().toLowerCase()).length
            )
        ){
            throw new Error("Erreur de validation de données");
        }else{
            let invitedList=inviteds;
            if(Array.isArray(inviteds)){
                invitedList=inviteds.filter(item=>item?.trim()?.length>0)
            }
            await pool.query('BEGIN');
            try{
                reservation_id=(await pool.query(`
                INSERT INTO reservations (name,start_at,end_at,room_id,reserved_by,status_id)
                VALUES ($1,$2,$3,$4,$5,$6) RETURNING id
            `,[subject, date+" "+start_at, date+" "+end_at, room_id,user.id,1])).rows[0].id || null;
            }catch(e){
                throw new Error(e.message);
            }
            try{
                for (const item of invitedList) {
                    const existsResult = await pool.query(`
                    SELECT count(*) AS total FROM inviteds
                    WHERE reservation_id = $1 AND LOWER(email)=LOWER($2)
                    `, [reservation_id, item]);
                    const user_exists = parseInt(existsResult.rows[0].total);

                    if (user_exists === 0) {
                    let reservation=await pool.query(`
                        INSERT INTO inviteds (email,reservation_id,is_registred)
                        VALUES ($1, $2, $3) RETURNING id
                    `, [item, reservation_id, await pool.query('SELECT id FROM users WHERE email=$1 LIMIT 1', [item]).then(result => result.rows.length > 0)]);
                    } else {
                        throw new Error("L'utilisateur '" + item + "' avait déja été invité.");
                    }
                }
                sendMail(
                    invitedList.join(', '),
                    `Invitation a la réunion: ${subject}`,
                    `
                        <h1>Salut 👋,</h1>
                        <p>Vous avez été invité à une réunion avec les détails suivants:</p>
                        <hr>
                        <table style="border-collapse: collapse; width: 100%; max-width: 600px;">
                            <thead>
                                <tr style="background-color: #f2f2f2;">
                                    <th style="text-align: center; padding: 10px; border: 1px solid #ddd;" colspan='2'>${subject}</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Reference</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${reservation_id||''}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Date</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${date}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Heure de début</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${start_at}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Heure de fin</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${end_at}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Salle</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${room_id}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Statut</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">EN ATTENTE DE VALIDATION</td>
                                </tr>
                            </tbody>
                        </table>
                        <hr>
                        <p><i>Pour plus de détails, veuillez vous connecter à votre compte Rooming.<i></p
                        <p>Rooming &copy; ${new Date().getFullYear()}</p>

                    `
                )
            }catch(e){
                throw new Error(e.message);
            }
            await pool.query('COMMIT');
            return res.status(200).json({ success:true,message: "La salle a été ajouté"});
        }
        }catch(error){
            console.log(error);
            await pool.query('ROLLBACK');
            return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
        }
    },
    list : async (req, res) => {
        const user=req.user
        try{
            if(user.role_id!=2){
                throw new Error("Vous n'etes pas autorisé à faire cette action");
            }
            const asyncData={
                list:await pool.query(`
                    SELECT
                        r.id, r.name as subject, r.start_at, r.end_at, r.validated_at, r.rejected_at, r.canceled_at,
                        st.id as status_id, st.name as status_name,
                        u.firstname as user_firstname, u.id as user_id, u.lastname as user_lastname, u.priority as user_priority,
                        m.id as minisery_id, m.name as ministery_name,
                        d.id as department_id, d.name as department_name
                    FROM reservations as r
                    INNER JOIN users as u ON r.reserved_by = u.id
                    INNER JOIN reservations_statuses st ON r.status_id = st.id
                    INNER JOIN rooms as rm ON r.room_id = rm.id
                    LEFT JOIN ministeries as m ON u.ministery_id = m.id
                    LEFT JOIN departments as d ON u.department_id = d.id
                    -- WHERE r.reserved_by = $1
                    ORDER BY r.created_at DESC
                `).then(result=>result.rows),
                stats:null
            }
            asyncData.stats=await pool.query(`
                    SELECT
                    COUNT(*) FILTER (
                        WHERE validated_at IS NOT NULL
                        OR canceled_at IS NOT NULL
                        OR rejected_at IS NOT NULL
                    ) AS processed,

                    COUNT(*) FILTER (
                        WHERE canceled_at IS NOT NULL
                        OR rejected_at IS NOT NULL
                    ) AS rejected,
                    
                    COUNT(*) FILTER (
                        WHERE validated_at IS NULL
                        AND canceled_at IS NULL
                        AND rejected_at IS NULL
                    ) AS processing,

                    COUNT(*) AS total

                    FROM reservations;
                `).then(result=>result.rows[0]||{ processed: 0, processing: 0, total: 0 });
            return res.status(200).json({ success:true,data: asyncData });
        }catch(error){
        return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
        }
    },
    my_list : async (req, res) => {
        const user=req.user
        try{
            if([2,3].indexOf(user.role_id)<0){
                throw new Error("Vous n'etes pas autorisé à faire cette action");
            }
            const asyncData={
                list:await pool.query(`
                    SELECT
                        r.id, r.name as subject, r.start_at, r.end_at, r.validated_at, r.rejected_at, r.canceled_at,
                        st.id as status_id, st.name as status_name,
                        u.firstname as user_firstname, u.id as user_id, u.lastname as user_lastname, u.priority as user_priority,
                        m.id as minisery_id, m.name as ministery_name,
                        d.id as department_id, d.name as department_name
                    FROM reservations as r
                    INNER JOIN users as u ON r.reserved_by = u.id
                    INNER JOIN reservations_statuses st ON r.status_id = st.id
                    INNER JOIN rooms as rm ON r.room_id = rm.id
                    LEFT JOIN ministeries as m ON u.ministery_id = m.id
                    LEFT JOIN departments as d ON u.department_id = d.id
                    WHERE r.reserved_by = $1
                    ORDER BY r.created_at DESC
                `,[user.id]).then(result=>result.rows),
                stats:null
            }
            asyncData.stats=await pool.query(`
                    SELECT
                    COUNT(*) FILTER (
                        WHERE reserved_by = $1
                        AND (validated_at IS NOT NULL
                        OR canceled_at IS NOT NULL
                        OR rejected_at IS NOT NULL)
                    ) AS processed,

                    COUNT(*) FILTER (
                        WHERE reserved_by = $1
                        AND (canceled_at IS NOT NULL
                        OR rejected_at IS NOT NULL)
                    ) AS rejected,
                    
                    COUNT(*) FILTER (
                        WHERE reserved_by = $1
                        AND (validated_at IS NULL
                        AND canceled_at IS NULL
                        AND rejected_at IS NULL)
                    ) AS processing,
                    COUNT(*) AS total
                    FROM reservations
                    WHERE reserved_by = $1
                `,[user.id]).then(result=>result.rows[0]||{ processed: 0, processing: 0, total: 0 });
            return res.status(200).json({ success:true,data: asyncData });
        }catch(error){
        return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
        }
    },
    all_mines : async (req, res) => {
        const user=req.user
        try{
            if([2,3].indexOf(user.role_id)<0){
                throw new Error("Vous n'etes pas autorisé à faire cette action");
            }
            const asyncData={
                list:await pool.query(`
                    SELECT
                        r.id, r.name as subject, r.start_at, r.end_at, r.validated_at, r.rejected_at, r.canceled_at,
                        st.id as status_id, st.name as status_name,
                        u.firstname as user_firstname, u.id as user_id, u.lastname as user_lastname, u.priority as user_priority,
                        m.id as minisery_id, m.name as ministery_name,
                        d.id as department_id, d.name as department_name
                    FROM reservations as r
                    INNER JOIN users as u ON r.reserved_by = u.id
                    INNER JOIN reservations_statuses st ON r.status_id = st.id
                    INNER JOIN rooms as rm ON r.room_id = rm.id
                    LEFT JOIN ministeries as m ON u.ministery_id = m.id
                    LEFT JOIN departments as d ON u.department_id = d.id
                    WHERE r.reserved_by = $1
                    ORDER BY r.created_at DESC
                `,[user.id]).then(result=>result.rows),
                stats:null
            }
            asyncData.stats=await pool.query(`
                    SELECT
                    COUNT(*) FILTER (
                        WHERE reserved_by = $1
                        AND (validated_at IS NOT NULL
                        OR canceled_at IS NOT NULL
                        OR rejected_at IS NOT NULL)
                    ) AS processed,

                    COUNT(*) FILTER (
                        WHERE reserved_by = $1
                        AND (canceled_at IS NOT NULL
                        OR rejected_at IS NOT NULL)
                    ) AS rejected,
                    
                    COUNT(*) FILTER (
                        WHERE reserved_by = $1
                        AND (validated_at IS NULL
                        AND canceled_at IS NULL
                        AND rejected_at IS NULL)
                    ) AS processing,
                    COUNT(*) AS total
                    FROM reservations
                    WHERE reserved_by = $1
                `,[user.id]).then(result=>result.rows[0]||{ processed: 0, processing: 0, total: 0 });
            return res.status(200).json({ success:true,data: asyncData });
        }catch(error){
        return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
        }
    },
    validate: async (req, res) => {
        const user=req.user
        const { reservation_id } = req.body;
        try{
            if(user.role_id!=2){
                throw new Error("Vous n'etes pas autorisé à faire cette action");
            }else if(!reservation_id || isNaN(reservation_id)){
                throw new Error("Erreur de validation de données");
            }else{
                const asyncData={
                    result:null
                }
                await pool.query('BEGIN');
                try{
                    asyncData.result=await pool.query(`
                        UPDATE reservations
                        SET validated_at = NOW(), status_id = 2
                        WHERE id = $1 AND validated_at IS NULL AND rejected_at IS NULL AND canceled_at IS NULL
                        RETURNING *
                    `, [reservation_id]);
                    if(asyncData.result.rows.length === 0) {
                        throw new Error("La réservation n'existe pas ou a déjà été traitée.");
                    }
                }catch(e){
                    throw new Error(e.message);
                }
                let reservation=asyncData.result.rows[0];
                const { start_at, end_at, room_id, subject } = reservation;
                sendMail((await pool.query("SELECT email from inviteds WHERE reservation_id=$1",[reservation_id])).rows?.map(item=>item.email)?.join(','),
                    `Annulation de la réunion: ${subject}`,
                    `
                        <h1>Salut 👋,</h1>
                        <p>La reunion <mark>${subject}</mark>, qui vous concerne, a ete confirme pour le ${(start_at+'').split('T')[0]} a ${((start_at+'').split('T')[0]).split(':00.')[0]}.
                        <br>Details de la reunion:</p>
                        <hr>
                        <table style="border-collapse: collapse; width: 100%; max-width: 600px;">
                            <thead>
                                <tr style="background-color: #f2f2f2;">
                                    <th style="text-align: center; padding: 10px; border: 1px solid #ddd;" colspan='2'>${subject}</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Reference</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${reservation_id||''}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Date</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${(start_at+'').split('T')[0]}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Heure de début</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${((start_at+'').split('T')[0]).split(':00.')[0]}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Heure de fin</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${((end_at+'').split('T')[0]).split(':00.')[0]}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Salle</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${room_id}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Statut</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">VALIDEE</td>
                                </tr>
                            </tbody>
                        </table>
                        <hr>
                        <p><i>Pour plus de détails, veuillez vous connecter à votre compte Rooming.<i></p
                        <p>Rooming &copy; ${new Date().getFullYear()}</p>

                `)
                await pool.query('COMMIT');
                return res.status(200).json({ success:true,message: "Réservation validée avec succès"});
            }
        }catch(error){
            await pool.query('ROLLBACK');
            return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
        }
    },
    reject: async (req, res) => {
        const user=req.user
        const { reservation_id } = req.body;
        try{
            if(user.role_id!=2){
                throw new Error("Vous n'etes pas autorisé à faire cette action");
            }else if(!reservation_id || isNaN(reservation_id)){
                throw new Error("Erreur de validation de données");
            }else{
                const asyncData={
                    result:null
                }
                await pool.query('BEGIN');
                try{
                    asyncData.result=await pool.query(`
                        UPDATE reservations
                        SET rejected_at = NOW(), status_id = 5
                        WHERE id = $1 AND validated_at IS NULL AND rejected_at IS NULL AND canceled_at IS NULL
                        RETURNING *
                    `, [reservation_id]);
                    if(asyncData.result.rows.length === 0) {
                        throw new Error("La réservation n'existe pas ou a déjà été traitée.");
                    }
                }catch(e){
                    throw new Error(e.message);
                }
                let reservation=asyncData.result.rows[0];
                const { start_at, end_at, room_id, subject } = reservation;
                sendMail((await pool.query("SELECT email from inviteds WHERE reservation_id=$1",[reservation_id])).rows?.map(item=>item.email)?.join(','),
                    `Annulation de la réunion: ${subject}`,
                    `
                        <h1>Salut 👋,</h1>
                        <p>Votre reunion <mark>${subject}</mark> a ete annulee.<br>La reunion comportait les details suivants:</p>
                        <hr>
                        <table style="border-collapse: collapse; width: 100%; max-width: 600px;">
                            <thead>
                                <tr style="background-color: #f2f2f2;">
                                    <th style="text-align: center; padding: 10px; border: 1px solid #ddd;" colspan='2'>${subject}</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Reference</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${reservation_id||''}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Date</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${(start_at+'').split('T')[0]}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Heure de début</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${((start_at+'').split('T')[0]).split(':00.')[0]}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Heure de fin</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${((end_at+'').split('T')[0]).split(':00.')[0]}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Salle</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${room_id}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Statut</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">REJETEE</td>
                                </tr>
                            </tbody>
                        </table>
                        <hr>
                        <p><i>Pour plus de détails, veuillez vous connecter à votre compte Rooming.<i></p
                        <p>Rooming &copy; ${new Date().getFullYear()}</p>

                `)
                await pool.query('COMMIT');
                return res.status(200).json({ success:true,message: "Réservation rejetée avec succès"});
            }
        }catch(error){
            await pool.query('ROLLBACK');
            return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
        }
    },
    cancel: async (req, res) => {
        const user=req.user
        const { reservation_id } = req.body;
        try{
            if(!reservation_id || isNaN(reservation_id)){
                throw new Error("Erreur de validation de données");
            }else{
                if(await pool.query('SELECT COUNT(*) AS total FROM reservations WHERE id = $1 AND reserved_by = $2', [reservation_id, user.id]).then(result => result.rows[0].total) === 0){
                    throw new Error("Vous n'etes pas autorisé à faire cette action");
                }
                asyncData={
                    result:null
                }
                await pool.query('BEGIN');
                try{
                    asyncData.result=await pool.query(`
                        UPDATE reservations
                        SET canceled_at = NOW(), status_id = 3
                        WHERE id = $1 AND rejected_at IS NULL AND canceled_at IS NULL
                        RETURNING *
                    `, [reservation_id]);
                    if(asyncData.result.rows.length === 0) {
                        throw new Error("La réservation n'existe pas ou a déjà été traitée.");
                    }
                }catch(e){
                    throw new Error(e.message);
                }
                let reservation=asyncData.result.rows[0];
                const { start_at, end_at, room_id, subject, date } = reservation;
                sendMail((await pool.query("SELECT email from inviteds WHERE reservation_id=$1",[reservation_id])).rows?.map(item=>item.email)?.join(','),
                    `Annulation de la réunion: ${subject}`,
                    `
                        <h1>Salut 👋,</h1>
                        <p>Votre reunion <mark>${subject}</mark> a ete annulee.<br>La reunion comportait les details suivants:</p>
                        <hr>
                        <table style="border-collapse: collapse; width: 100%; max-width: 600px;">
                            <thead>
                                <tr style="background-color: #f2f2f2;">
                                    <th style="text-align: center; padding: 10px; border: 1px solid #ddd;" colspan='2'>${subject}</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Reference</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${reservation_id||''}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Date</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${((start_at+'').split('T')[0])}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Heure de début</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${((start_at+'').split('T')[0]).split(':00.')[0]}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Heure de fin</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${((end_at+'').split('T')[0]).split(':00.')[0]}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Salle</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${room_id}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Statut</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">ANNULEE</td>
                                </tr>
                            </tbody>
                        </table>
                        <hr>
                        <p><i>Pour plus de détails, veuillez vous connecter à votre compte Rooming.<i></p
                        <p>Rooming &copy; ${new Date().getFullYear()}</p>

                `)
                await pool.query('COMMIT');
                return res.status(200).json({ success:true,message: "Réservation annulée avec succès"});
            }
        }catch(error){
            await pool.query('ROLLBACK');
            return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
        }
    },
    request_modification: async (req, res) => {
        const user=req.user
        const { reservation_id } = req.body;
        try{
            if(!reservation_id || isNaN(reservation_id)){
                throw new Error("Erreur de validation de données");
            }else{
                if(await pool.query('SELECT COUNT(*) AS total FROM reservations WHERE id = $1 AND reserved_by = $2', [reservation_id, user.id]).then(result => result.rows[0].total) === 0){
                    throw new Error("Vous n'etes pas autorisé à faire cette action");
                }
                asyncData={
                    result:null
                }
                await pool.query('BEGIN');
                try{
                    asyncData.result=await pool.query(`
                        UPDATE reservations
                        SET status_id = 4
                        WHERE id = $1 AND validated_at IS NULL AND rejected_at IS NULL AND canceled_at IS NULL
                        RETURNING *
                    `, [reservation_id]);
                    if(asyncData.result.rows.length === 0) {
                        throw new Error("La réservation n'existe pas ou a déjà été traitée.");
                    }
                }catch(e){
                    throw new Error(e.message);
                }
                let reservation=asyncData.result.rows[0];
                const { start_at, end_at, room_id, subject, date } = reservation;
                sendMail((await pool.query("SELECT email from users WHERE id=$1",[asyncData.result.reserved_by])).rows?.map(item=>item.email)?.join(','),
                    `Demande de modificaction de votrereservation: ${subject}`,
                    `
                        <h1>Salut 👋,</h1>
                        <p>Votre reservation <mark>${subject}</mark> est en conflit de salle avec une autre. On vous propose de choisir une autre salle ou de modifier les dates de la reservation.
                        <br>La reservation contient les details suivants:</p>
                        <hr>
                        <table style="border-collapse: collapse; width: 100%; max-width: 600px;">
                            <thead>
                                <tr style="background-color: #f2f2f2;">
                                    <th style="text-align: center; padding: 10px; border: 1px solid #ddd;" colspan='2'>${subject}</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Reference</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${reservation_id||''}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Date</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${((start_at+'').split('T')[0])}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Heure de début</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${((start_at+'').split('T')[0]).split(':00.')[0]}</td>
                                </tr>
                                <tr>
                                    <td style="padding: 10px; border: 1px solid #ddd;">Heure de fin</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${((end_at+'').split('T')[0]).split(':00.')[0]}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Salle</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">${room_id}</td>
                                </tr>
                                <tr style="background-color: #f9f9f9;">
                                    <td style="padding: 10px; border: 1px solid #ddd;">Statut</td>
                                    <td style="padding: 10px; border: 1px solid #ddd;">EN ATTENTE DE MODIFICATION</td>
                                </tr>
                            </tbody>
                        </table>
                        <hr>
                        <p><i>Pour plus de détails, veuillez vous connecter à votre compte Rooming.<i></p
                        <p>Rooming &copy; ${new Date().getFullYear()}</p>

                `)
                await pool.query('COMMIT');
                return res.status(200).json({ success:true,message: "Réservation annulée avec succès"});
            }
        }catch(error){
            await pool.query('ROLLBACK');
            return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
        }
    },
}