// models/reminder.model.js
module.exports = (sequelize, DataTypes) => {
  const Reminder = sequelize.define('Reminder', {
    title: {
      type: DataTypes.STRING,
      allowNull: false
    },
    text: {
      type: DataTypes.STRING,
      allowNull: true
    },
    date: {
      type: DataTypes.STRING,
      allowNull: false
    },
    time: {
      type: DataTypes.STRING,
      allowNull: false
    }
  }, {
    tableName: 'reminders',  // use lowercase table name
    timestamps: true
  });

  return Reminder;
};
