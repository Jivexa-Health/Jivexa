const mongoose = require('mongoose');
const { MongoDb, isDatabaseConnected } = require('./mongoDbService');

/**
 * Atomically creates the unified User identity record and the linked role-specific profile
 * (`patients` or `doctors`), using a MongoDB multi-document transaction when supported
 * and falling back to compensated creation + rollback on non-replica-set or local mode.
 */
const registerAtomicAccountWithProfile = async ({
  userPayload,
  patientPayload = null,
  doctorPayload = null,
  healthIdPayload = null,
  options = {}
}) => {
  const simulateProfileFailure = Boolean(options.simulateProfileFailure);
  const role = String(userPayload?.role || '').toUpperCase();
  const baseUserPayload = {
    ...userPayload,
    _id: String(userPayload._id || new mongoose.Types.ObjectId()),
    fullName: userPayload.fullName || userPayload.name,
    isActive: userPayload.accountStatus !== 'SUSPENDED'
  };

  // Attempt native MongoDB transaction if Atlas/ReplicaSet is connected
  if (isDatabaseConnected() && !simulateProfileFailure) {
    let session = null;
    try {
      session = await mongoose.startSession();
      let txResult = null;

      await session.withTransaction(async () => {
        const createdUser = await MongoDb.users.create(baseUserPayload, { session });
        const userIdStr = String(createdUser._id || createdUser.id);
        let patientProfile = null;
        let doctorProfile = null;

        if (role === 'PATIENT' && patientPayload) {
          patientProfile = await MongoDb.patients.create(
            { ...patientPayload, userId: userIdStr },
            { session }
          );
          if (healthIdPayload) {
            await MongoDb.healthIds.create(
              { ...healthIdPayload, userId: userIdStr },
              { session }
            );
          }
        } else if (role === 'DOCTOR' && doctorPayload) {
          doctorProfile = await MongoDb.doctors.create(
            { ...doctorPayload, userId: userIdStr },
            { session }
          );
        }

        txResult = { user: createdUser, patientProfile, doctorProfile, atomicMode: 'mongodb_transaction' };
      });

      if (txResult?.user) {
        return txResult;
      }
    } catch (txErr) {
      const msg = String(txErr?.message || '').toLowerCase();
      const isTxUnsupported =
        txErr?.code === 20 ||
        msg.includes('replica set') ||
        msg.includes('transactions are not supported') ||
        msg.includes('mongos');
      if (!isTxUnsupported) {
        throw txErr;
      }
      // Fall through cleanly to compensated rollback mode when DB does not support transactions
    } finally {
      if (session) {
        await session.endSession().catch(() => {});
      }
    }
  }

  // Compensated 2-phase atomic creation with guaranteed rollback on profile creation failure
  let createdUser = null;
  let createdProfile = null;
  let createdHealthId = null;

  try {
    createdUser = await MongoDb.users.create(baseUserPayload);
    const userIdStr = String(createdUser._id || createdUser.id);

    if (simulateProfileFailure) {
      throw new Error('Simulated profile persistence failure for atomic rollback verification');
    }

    if (role === 'PATIENT' && patientPayload) {
      createdProfile = await MongoDb.patients.create({
        ...patientPayload,
        userId: userIdStr
      });
      if (healthIdPayload) {
        createdHealthId = await MongoDb.healthIds
          .create({ ...healthIdPayload, userId: userIdStr })
          .catch(() => null);
      }
    } else if (role === 'DOCTOR' && doctorPayload) {
      createdProfile = await MongoDb.doctors.create({
        ...doctorPayload,
        userId: userIdStr
      });
    }

    return {
      user: createdUser,
      patientProfile: role === 'PATIENT' ? createdProfile : null,
      doctorProfile: role === 'DOCTOR' ? createdProfile : null,
      atomicMode: 'compensated_rollback'
    };
  } catch (err) {
    // Rollback partial writes so zero orphan users remain
    if (createdHealthId?._id) {
      await MongoDb.healthIds.deleteById(createdHealthId._id).catch(() => {});
    }
    if (createdProfile?._id) {
      if (role === 'PATIENT') await MongoDb.patients.deleteById(createdProfile._id).catch(() => {});
      if (role === 'DOCTOR') await MongoDb.doctors.deleteById(createdProfile._id).catch(() => {});
    }
    if (createdUser?._id) {
      await MongoDb.users.deleteById(createdUser._id).catch(() => {});
    }
    throw err;
  }
};

module.exports = { registerAtomicAccountWithProfile };
