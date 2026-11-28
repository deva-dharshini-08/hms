/**
 * Activate and Normalize Core Demo & Primary Admin Accounts
 */
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

async function run() {
  await mongoose.connect('mongodb://127.0.0.1:27017/hms');
  console.log('Connected to MongoDB');

  const db = mongoose.connection.collection('users');
  const rolesDb = mongoose.connection.collection('roles');

  const superAdminRole = await rolesDb.findOne({ name: 'SUPER_ADMIN' });
  const hospitalAdminRole = await rolesDb.findOne({ name: 'HOSPITAL_ADMIN' });
  const labTechRole = await rolesDb.findOne({ name: 'LAB_TECH' });
  const pharmRole = await rolesDb.findOne({ name: 'PHARMACIST' });
  const docRole = await rolesDb.findOne({ name: 'DOCTOR' });
  const nurseRole = await rolesDb.findOne({ name: 'NURSE' });
  const recepRole = await rolesDb.findOne({ name: 'RECEPTIONIST' });

  const passHashStandard = await bcrypt.hash('Password123!', 10);
  const passHashLab = await bcrypt.hash('LabPassword123!', 10);
  const passHashAdmin = await bcrypt.hash('AdminPassword123!', 10);
  const passHashHospitalAdmin = await bcrypt.hash('HospitalAdmin123!', 10);

  // 1. Primary Owner Account (Deva Dharshini Chitturi)
  const passHashOwner = await bcrypt.hash('12345678', 10);
  await db.updateOne(
    { email: '99250040853@klu.ac.in' },
    {
      $set: {
        role: superAdminRole._id,
        roleName: 'SUPER_ADMIN',
        status: 'active',
        isActive: true,
        password: passHashOwner,
        isEmailVerified: true,
      },
    }
  );
  console.log('Updated 99250040853@klu.ac.in to SUPER_ADMIN (active)');

  // 2. Super Admin Account
  await db.updateOne(
    { email: 'admin@hms.com' },
    {
      $set: {
        role: superAdminRole._id,
        roleName: 'SUPER_ADMIN',
        status: 'active',
        isActive: true,
        password: passHashAdmin,
        isEmailVerified: true,
      },
    }
  );
  console.log('Updated admin@hms.com to SUPER_ADMIN (active, AdminPassword123!)');

  // 3. Hospital Admin Account
  await db.updateOne(
    { email: 'hospitaladmin@hms.com' },
    {
      $set: {
        role: hospitalAdminRole._id,
        roleName: 'HOSPITAL_ADMIN',
        status: 'active',
        isActive: true,
        password: passHashHospitalAdmin,
        isEmailVerified: true,
      },
    }
  );
  console.log('Updated hospitaladmin@hms.com to HOSPITAL_ADMIN (active, HospitalAdmin123!)');

  // 4. Lab Technician Account
  await db.updateOne(
    { email: 'lab@hms.com' },
    {
      $set: {
        role: labTechRole._id,
        roleName: 'LAB_TECH',
        status: 'active',
        isActive: true,
        password: passHashLab,
        isEmailVerified: true,
      },
    }
  );
  console.log('Updated lab@hms.com to LAB_TECH (active, LabPassword123!)');

  // Also ensure personal lab account is active
  await db.updateOne(
    { email: 'chitturidevadharshini@gmail.com' },
    {
      $set: {
        role: labTechRole._id,
        roleName: 'LAB_TECH',
        status: 'active',
        isActive: true,
        password: passHashLab,
        isEmailVerified: true,
      },
    }
  );
  console.log('Updated chitturidevadharshini@gmail.com to LAB_TECH (active, LabPassword123!)');

  // 5. Pharmacist Account
  await db.updateOne(
    { email: 'pharmacist@hms.com' },
    {
      $set: {
        role: pharmRole._id,
        roleName: 'PHARMACIST',
        status: 'active',
        isActive: true,
        password: passHashStandard,
        isEmailVerified: true,
      },
    }
  );
  console.log('Updated pharmacist@hms.com to PHARMACIST (active, Password123!)');

  // 6. Doctor Account
  await db.updateOne(
    { email: 'doctor@hms.com' },
    {
      $set: {
        role: docRole._id,
        roleName: 'DOCTOR',
        status: 'active',
        isActive: true,
        password: passHashStandard,
        isEmailVerified: true,
      },
    }
  );
  console.log('Updated doctor@hms.com to DOCTOR (active, Password123!)');

  // 7. Nurse Account
  await db.updateOne(
    { email: 'devadharshinichitturi55@gmail.com' },
    {
      $set: {
        role: nurseRole._id,
        roleName: 'NURSE',
        status: 'active',
        isActive: true,
        password: passHashStandard,
        isEmailVerified: true,
      },
    }
  );
  console.log('Updated devadharshinichitturi55@gmail.com to NURSE (active, Password123!)');

  // 8. Receptionist Account
  await db.updateOne(
    { email: 'reception@hms.com' },
    {
      $set: {
        role: recepRole._id,
        roleName: 'RECEPTIONIST',
        status: 'active',
        isActive: true,
        password: passHashStandard,
        isEmailVerified: true,
      },
    }
  );
  console.log('Updated reception@hms.com to RECEPTIONIST (active, Password123!)');

  // 9. Patient Account
  const patRole = await rolesDb.findOne({ name: 'PATIENT' });
  await db.updateOne(
    { email: 'patient@hms.com' },
    {
      $set: {
        role: patRole._id,
        roleName: 'PATIENT',
        status: 'active',
        isActive: true,
        password: passHashStandard,
        isEmailVerified: true,
      },
    }
  );
  console.log('Updated patient@hms.com to PATIENT (active, Password123!)');

  await mongoose.disconnect();
  console.log('Finished successfully.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

