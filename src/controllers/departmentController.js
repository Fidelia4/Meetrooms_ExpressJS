const pool = require('../configs/db');

exports.Departments = {
  list: async (req, res) => {
    try {
      const { ministery_id } = req.query; // On récupère l'id du ministère depuis la query string
      const asyncData = {
        list: [],
        stats: null
      };

      // Vérification de la présence de ministery_id
      if (!ministery_id || isNaN(Number(ministery_id))) {
        return res.status(400).json({ success: false, message: "ministery_id invalide ou manquant" });
      }

      // Récupérer les départements du ministère demandé
      asyncData.list = await pool.query(`
        SELECT 
          d.id,
          d.name AS department_name,
          d.created_at,
          d.created_by,
          d.ministery_id,
          m.name AS ministery_name
        FROM departments d
        LEFT JOIN ministeries m ON d.ministery_id = m.id
        WHERE d.ministery_id = $1
        ORDER BY d.name ASC
      `, [ministery_id]).then(result => result.rows);

      // Statistiques pour ce ministère
      asyncData.stats = {
        total: asyncData.list.length
      };

      return res.status(200).json({ success: true, data: asyncData });
    } catch (error) {
      return res.status(400).json({ success: false, message: error.message || "Internal server error" });
    }
  }
}