const pool = require('../configs/db');

exports.Rooms={
    create : async (req, res) => {
        const user=req.user
        const {
            name,
            capacity,
            equipements,
        } = req.body;
        try{
            if(user.role_id!=1){
                throw new Error("Vous n'etes pas autorisé à faire cette action");
            }else if(!name || !equipements || isNaN(capacity) || !Array.isArray(equipements) || (equipements.length>0 
            && 
            equipements?.filter(item=>
                item?.name?.trim()?.length>0 && item?.value?.trim()?.length==0 ||
                item?.name?.trim()?.length==0 && item?.value?.trim()?.length>0 ||
                item?.name?.trim()?.length>0 && isNaN(item?.value)
            ).length>0
        )){
            throw new Error("Erreur de validation de données");
        }else if((await pool.query('SELECT name FROM rooms WHERE LOWER(name)=LOWER($1) LIMIT 1',[name])).rows?.length>0) throw new Error("La salle existe déjà.");
        else{
            let equipementList=equipements;
            if(Array.isArray(equipements)){
                equipementList=equipements.filter(item=>item?.name?.trim()?.length>0 && item?.value?.trim()?.length>0)
            }
            await pool.query('BEGIN');
            let room_id=null;
            try{
            room_id=(await pool.query(`
                INSERT INTO rooms (name,capacity,created_by)
                VALUES ($1,$2,$3) RETURNING id
            `,[name, Number(capacity), user.id])).rows[0].id || null;
            }catch(e){
                throw new Error(e.message);
            }
            try{
                for (const item of equipementList) {
                    const existsResult = await pool.query(`
                    SELECT count(*) AS total FROM equipements
                    WHERE room_id = $1 AND LOWER(name)=LOWER($2)
                    `, [room_id, item]);
                    const department_exists = parseInt(existsResult.rows[0].total);

                    if (department_exists === 0) {
                    await pool.query(`
                        INSERT INTO equipements (name,quantity,room_id,created_by)
                        VALUES ($1, $2, $3, $4)
                    `, [item.name, item.value, room_id, user.id]);
                    } else {
                    throw new Error("Cet equipement '" + item + "' existe déjà dans la salle.");
                    }
                }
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
            // if(user.role_id!=2 && user.role_id!=1){
            //     throw new Error("Vous n'etes pas autorisé à faire cette action");
            // }
            const asyncData={
                list:await pool.query(`
                    SELECT 
                    r.id,
                    r.name,
                    r.capacity,
                    res.start_at,
                    res.end_at
                    FROM rooms r
                    LEFT JOIN LATERAL (
                    SELECT start_at, end_at
                    FROM reservations
                    WHERE room_id = r.id AND validated_at IS NOT NULL
                    ORDER BY validated_at DESC
                    LIMIT 1
                    ) res ON true;  
                `).then(result=>result.rows),
                stats:null
            }
            asyncData.stats=await pool.query(`
                    SELECT
                    COUNT(*) AS total,
                    
                    COUNT(*) FILTER (
                        WHERE NOT EXISTS (
                        SELECT 1 FROM reservations r2 
                        WHERE r2.room_id = rooms.id AND r2.status_id = 2
                        )
                    ) AS available,
                    
                    COUNT(*) FILTER (
                        WHERE EXISTS (
                        SELECT 1 FROM reservations r2 
                        WHERE r2.room_id = rooms.id AND r2.status_id = 2
                        )
                    ) AS occupied

                    FROM rooms;
                `,[]).then(result=>result.rows[0]||{ processed: 0, processing: 0, total: 0 });
            return res.status(200).json({ success:true,data: asyncData });
        }catch(error){
            return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
        }
    },
    update : async (req, res) => {
        const user = req.user;
        const { id, name, capacity, equipements } = req.body;
        try {
            if (user.role_id != 1) {
                throw new Error("Vous n'etes pas autorisé à faire cette action");
            } else if (!id || !name || isNaN(capacity) || !equipements || !Array.isArray(equipements)) {
                throw new Error("Erreur de validation de données");
            }
            // Vérifier unicité du nom (hors salle courante)
            if ((await pool.query('SELECT id FROM rooms WHERE LOWER(name)=LOWER($1) AND id<>$2 LIMIT 1', [name, id])).rows?.length > 0)
                throw new Error("Le nom de la salle existe déjà.");

            await pool.query("BEGIN");
            await pool.query(`
                UPDATE rooms SET
                    name = $1,
                    capacity = $2
                WHERE id = $3
            `, [name, Number(capacity), id]);

            // Mise à jour des équipements : on supprime puis on réinsère (simple et sûr)
            await pool.query(`DELETE FROM equipements WHERE room_id = $1`, [id]);
            for (const item of equipements) {
                if (item?.name?.trim()?.length > 0 && item?.value?.toString().trim().length > 0 && !isNaN(item.value)) {
                    await pool.query(`
                        INSERT INTO equipements (name, quantity, room_id, created_by)
                        VALUES ($1, $2, $3, $4)
                    `, [item.name, item.value, id, user.id]);
                }
            }
            await pool.query("COMMIT");
            return res.status(200).json({ success: true, message: "Salle modifiée avec succès" });
        } catch (error) {
            await pool.query("ROLLBACK");
            return res.status(400).json({ success: false, message: error.message || "Internal server error" });
        }
    },
    disable : async (req, res) => {
        const user = req.user;
        const { id } = req.body;
        try {
            if (user.role_id != 1) {
                throw new Error("Vous n'etes pas autorisé à faire cette action");
            }
            // Vérifier que la salle existe et n'est pas déjà désactivée
            const target = await pool.query('SELECT * FROM rooms WHERE id=$1 LIMIT 1', [id]);
            if (!target.rows.length) throw new Error("Salle introuvable");
            if (target.rows[0].disabled_at) throw new Error("Salle déjà désactivée");

            await pool.query("BEGIN");
            await pool.query(`
                UPDATE rooms SET
                    disabled_at = NOW()
                WHERE id = $1
            `, [id]);
            await pool.query("COMMIT");
            return res.status(200).json({ success: true, message: "Salle désactivée avec succès" });
        } catch (error) {
            await pool.query("ROLLBACK");
            return res.status(400).json({ success: false, message: error.message || "Internal server error" });
        }
    }
}