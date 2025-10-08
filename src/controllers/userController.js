const pool = require('../configs/db');
const { generateID } = require('../helpers/tools');
const bcrypt=require("bcrypt");
const sendMail = require('../services/sendMail');

exports.Users={
  create : async (req, res) => {
    const user=req.user
    const {
      firstname, //required
      lastname, //required
      email, //required
      department_id, //required
      ministery_id, //required
      phone, //required
      role_id,
      post, //required
      address //optional
    } = req.body;
    try{
      if(user.role_id!=1){
            throw new Error("Vous n'etes pas autorisé à faire cette action");
      }else if(!firstname || (role_id!=1 && (!department_id || !ministery_id)) || !lastname || !post || !role_id || !email || !phone
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || firstname?.trim()?.length<2 || firstname?.trim()?.length>50
        || lastname?.trim()?.length<2 || lastname?.trim()?.length>50 || phone?.trim()?.length!==10
        || email?.trim()?.length<5 || email?.trim()?.length>120){
          throw new Error("Erreur de validation de données");
      }else if((await pool.query('SELECT id FROM users WHERE email=$1 LIMIT 1',[email])).rows?.length>0) throw new Error("Cet email existe déjà.");
      else if((await pool.query('SELECT id FROM users WHERE phone=$1 LIMIT 1',[phone])).rows?.length>0) throw new Error("Ce numéro de téléphone existe déjà.");
      else{
        const passwordCountLetters=Math.floor(Math.random() * 8);
        const password=await generateID(passwordCountLetters,8-passwordCountLetters,false)
        const matricule=await generateID();
        let result;
        await pool.query("BEGIN");
        try {
          
          result=await pool.query(`
            INSERT INTO users (firstname,lastname,email,password, department_id, ministery_id, role_id, post, address, matricule,phone,created_by)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
            `,[firstname, lastname, email, await bcrypt.hash(password, 12), Number(department_id)||null, Number(ministery_id)||null, Number(role_id), post, address, matricule,phone,user?.id||null]
          );
        } catch (error) {
          console.log(error);
        }
        sendMail(
          email,
          'Creation de compte',
          `
            <h1>Bienvenu sur Meetrooms 👋</h1>
            <br>
            <p>Votre ompte à été crée avec les identifiants suivants:</p>
            <p style="margin-top:-8px">Matricule: <b>${matricule}</b></p>
            <p style="margin-top:-8px">Mot de passe: <b>${password}</b></p>
            <br>
            <hr>
            <p><i>Merci de bien voulloir vous connecter à pour Meetrooms pour changer votre mot de passe</i></p>
          `
        );
        await pool.query('COMMIT');
        return res.status(200).json({ success:true,message: "Usuario creado con exito"});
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
      // Récupérer la liste des utilisateurs avec leurs infos principales
      asyncData.list = await pool.query(`
        SELECT 
          u.id,
          u.firstname,
          u.lastname,
          u.email,
          u.matricule,
          u.phone,
          u.post,
          u.address,
          u.role_id,
          r.name as role_name,
          u.department_id,
          d.name as department_name,
          u.ministery_id,
          m.name as ministery_name,
          u.created_by,
          u.verified_at,
          u.created_at
        FROM users u
        LEFT JOIN roles r ON u.role_id = r.id
        LEFT JOIN departments d ON u.department_id = d.id
        LEFT JOIN ministeries m ON u.ministery_id = m.id
        ORDER BY u.id DESC
      `).then(result => result.rows);

      // Statistiques globales sur les utilisateurs
      asyncData.stats = await pool.query(`
        SELECT 
          COUNT(*) AS total,
          COUNT(*) FILTER (WHERE u.verified_at IS NOT NULL) AS verified,
          COUNT(*) FILTER (WHERE u.verified_at IS NULL) AS not_verified
        FROM users u
      `).then(result => result.rows[0] || { total: 0, verified: 0, not_verified: 0 });

      return res.status(200).json({ success: true, data: asyncData });
    } catch (error) {
      return res.status(400).json({ success: false, message: error.message || "Internal server error" });
    }
  },
  update : async (req, res) => {
    const user = req.user;
    const {
      id, // id de l'utilisateur à modifier
      firstname,
      lastname,
      email,
      department_id,
      ministery_id,
      phone,
      role_id,
      post,
      address
    } = req.body;
    try {
      if (user.role_id != 1) {
        throw new Error("Vous n'etes pas autorisé à faire cette action");
      } else if (!id || !firstname || (role_id != 1 && (!department_id || !ministery_id)) || !lastname || !post || !role_id || !email || !phone
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || firstname?.trim()?.length < 2 || firstname?.trim()?.length > 50
        || lastname?.trim()?.length < 2 || lastname?.trim()?.length > 50 || phone?.trim()?.length !== 10
        || email?.trim()?.length < 5 || email?.trim()?.length > 120) {
        throw new Error("Erreur de validation de données");
      }
      // Vérifier unicité email et téléphone (hors utilisateur courant)
      if ((await pool.query('SELECT id FROM users WHERE email=$1 AND id<>$2 LIMIT 1', [email, id])).rows?.length > 0)
        throw new Error("Cet email existe déjà.");
      if ((await pool.query('SELECT id FROM users WHERE phone=$1 AND id<>$2 LIMIT 1', [phone, id])).rows?.length > 0)
        throw new Error("Ce numéro de téléphone existe déjà.");

      await pool.query("BEGIN");
      await pool.query(`
        UPDATE users SET
          firstname=$1,
          lastname=$2,
          email=$3,
          department_id=$4,
          ministery_id=$5,
          role_id=$6,
          post=$7,
          address=$8,
          phone=$9
        WHERE id=$10
      `, [
        firstname,
        lastname,
        email,
        Number(department_id) || null,
        Number(ministery_id) || null,
        Number(role_id),
        post,
        address,
        phone,
        id
      ]);
      await pool.query("COMMIT");
      return res.status(200).json({ success: true, message: "Utilisateur modifié avec succès" });
    } catch (error) {
      await pool.query("ROLLBACK");
      return res.status(400).json({ success: false, message: error.message || "Internal server error" });
    }
  },
  disable : async (req, res) => {
    const user = req.user;
    const { id } = req.body; // id de l'utilisateur à désactiver
    try {
      if (user.role_id != 1) {
        throw new Error("Vous n'etes pas autorisé à faire cette action");
      }
      // Vérifier que l'utilisateur existe et n'est pas déjà désactivé
      const target = await pool.query('SELECT * FROM users WHERE id=$1 LIMIT 1', [id]);
      if (!target.rows.length) throw new Error("Utilisateur introuvable");
      if (target.rows[0].disabled_at) throw new Error("Utilisateur déjà désactivé");

      // Générer un suffixe unique pour anonymiser email et téléphone
      const suffix = `__disabled_${Date.now()}`;
      const newEmail = target.rows[0].email + suffix;
      const newPhone = target.rows[0].phone + suffix;

      await pool.query("BEGIN");
      // On anonymise l'email et le téléphone, et on marque comme désactivé
      await pool.query(`
        UPDATE users SET
          email = $1,
          phone = $2,
          disabled_at = NOW()
        WHERE id = $3
      `, [newEmail, newPhone, id]);
      // On ferme toutes les sessions actives de cet utilisateur
      await pool.query(`
        UPDATE connexions SET closed_at = NOW()
        WHERE user_id = $1 AND closed_at IS NULL
      `, [id]);
      await pool.query("COMMIT");
      return res.status(200).json({ success: true, message: "Utilisateur désactivé avec succès" });
    } catch (error) {
      await pool.query("ROLLBACK");
      return res.status(400).json({ success: false, message: error.message || "Internal server error" });
    }
  }
}