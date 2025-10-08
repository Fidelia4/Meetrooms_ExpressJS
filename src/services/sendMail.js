const nodemailer = require('nodemailer');
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_PASSWORD
  }
});
const sendMail=async (destination, subject, content)=>{
  try {
    const info = await transporter.sendMail({
      from: '"Rooming" <tu_correo@gmail.com>',
      to: destination,
      subject: subject,
      html: content,
    });

    console.log('Mailenvoyee:', info.messageId);
  } catch (error) {
    console.error("Erreur d'envoi de mail:", error);
  }
}
module.exports = sendMail;