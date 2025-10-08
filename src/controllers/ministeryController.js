const pool = require('../configs/db');

exports.Ministeries={
    create : async (req, res) => {
        const user=req.user
        const {
          name,
          departments,
        } = req.body;
        try{
          if(user.role_id!=1){
              throw new Error("Vous n'etes pas autorisé à faire cette action");
          }else if(!name || !departments || !Array.isArray(departments) || departments.lastname==0 || departments.filter(item=>item.length>0).length==0){
              throw new Error("Erreur de validation de données");
          }else if((await pool.query('SELECT name FROM ministeries WHERE LOWER(name)=LOWER($1) LIMIT 1',[name])).rows?.length>0) throw new Error("Le ministère existe déjà.");
          else{
            await pool.query('BEGIN');
            let ministery_id=null;
            try{
              ministery_id=(await pool.query(`
                INSERT INTO ministeries (name,created_by)
                VALUES ($1,$2) RETURNING id
            `,[name, user.id])).rows[0].id || null;
            }catch(e){
              throw new Error(e.message);
            }
            try{
              for (const item of departments) {
                const existsResult = await pool.query(`
                  SELECT count(*) AS total FROM departments
                  WHERE ministery_id = $1 AND LOWER(name)=LOWER($2)
                `, [ministery_id, item]);
                const department_exists = parseInt(existsResult.rows[0].total);

                if (department_exists === 0) {
                  await pool.query(`
                    INSERT INTO departments (ministery_id, name, created_by)
                    VALUES ($1, $2, $3)
                  `, [ministery_id, item, user.id]);
                } else {
                  throw new Error("Le département '" + item + "' existe déjà.");
                }
              }
            }catch(e){
                throw new Error(e.message);
            }
            await pool.query('COMMIT');
            return res.status(200).json({ success:true,message: "Le ministère a été ajouté"});
          }
        }catch(error){
            await pool.query('ROLLBACK');
            return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
        }
    },
    list : async (req, res) => {
        try {
            const asyncData = {
                list: [],
                stats: null
            };

            // Récupérer la liste des ministères
            asyncData.list = await pool.query(`
                SELECT 
                    m.id,
                    m.name,
                    m.created_by,
                    m.created_at,
                    COUNT(d.id) AS departments_count
                FROM ministeries m
                LEFT JOIN departments d ON d.ministery_id = m.id
                GROUP BY m.id
                ORDER BY m.created_at DESC
            `).then(result => result.rows);

            // Statistiques globales sur les ministères
            asyncData.stats = await pool.query(`
                SELECT 
                    COUNT(*) AS total,
                    COUNT(*) FILTER (WHERE m.created_at >= NOW() - INTERVAL '30 days') AS created_last_30_days
                FROM ministeries m
            `).then(result => result.rows[0] || { total: 0, created_last_30_days: 0 });

            return res.status(200).json({ success: true, data: asyncData });
        } catch (error) {
            return res.status(400).json({ success: false, message: error.message || "Internal server error" });
        }
    },
    departments : async (req, res) => {
        const user=req.user
        const ministery_id  = req.params.ministery_id;
        console.log(ministery_id)
        try{
            if(user.role_id!=1){
                throw new Error("Vous n'etes pas autorisé à faire cette action");
            }else if(!ministery_id || isNaN(Number(ministery_id)) || Number(ministery_id)<=0){
                throw new Error("Erreur de validation de données");
            }
            const asyncData={
                list:await pool.query(`
                    SELECT 
                    id,
                    name
                    FROM departments
                    WHERE ministery_id=$1
                    ORDER BY created_at DESC
                `,[ministery_id]).then(result=>result.rows),
            }
            return res.status(200).json({ success:true,data: asyncData });
        }catch(error){
            return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
        }
    }
}