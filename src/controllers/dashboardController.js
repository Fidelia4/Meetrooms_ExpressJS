const pool = require('../configs/db');

exports.Dashboards={
  constroller : async (req, res) => {
    const user=req.user
    try{
        const asyncData={
            totals:{
                rooms:await pool.query('SELECT count(*) AS total FROM rooms').then(result=>result.rows[0].total),
                reservations:await pool.query('SELECT count(*) AS total FROM reservations').then(result=>result.rows[0].total),
                pending_reservations:await pool.query('SELECT count(*) AS total FROM reservations WHERE validated_at IS NULL AND rejected_at IS NULL AND canceled_at IS NULL').then(result=>result.rows[0].total),
                available_rooms:await pool.query('SELECT count(*) AS total FROM rooms WHERE id NOT IN (SELECT room_id FROM reservations)').then(result=>result.rows[0].total),
            }
        }
        return res.status(200).json({ success:true,data: asyncData });
    }catch(error){
      return res.status(400).json({ success:false,message:error.message|| "Internal server error"});
    }
  }
}