const { MongoDb, isDatabaseConnected } = require('../services/mongoDbService');
const Doctor = require('../models/Doctor');
const { getUserRoles } = require('../middleware/authMiddleware');
const { doctorProfileUpdateSchema } = require('../validators/userValidators');
const { recordAuditLog } = require('../services/auditService');
const {
  IST_TIMEZONE,
  WEEKDAYS,
  DEFAULT_SLOT_DURATION_MINUTES,
  DEFAULT_WORKING_DAYS,
  isValidDateStr,
  getIstTodayStr,
  addDaysToDateStr,
  getDayAbbrev,
  buildDefaultAvailabilitySchedule,
  validateAndNormalizeAvailabilitySchedule,
  deriveLegacySummaryFields,
  buildDoctorAvailabilityForDate
} = require('../services/doctorScheduleService');

const DEFAULT_DOCTOR_DAYS = DEFAULT_WORKING_DAYS;
const ACTIVE_APPT_STATUSES = ['Pending', 'Confirmed', 'Upcoming', 'In Consultation'];

const isDoctorApproved = (user) => {
  if (!user) return false;
  const roles = getUserRoles(user);
  if (!roles.includes('DOCTOR')) return false;
  if (user.accountStatus === 'SUSPENDED' || user.isActive === false) return false;
  if (String(user.roleStatuses?.DOCTOR || '').toUpperCase() === 'REVOKED') return false;
  const status = String(user.verificationStatus || user.doctorVerification?.status || 'PENDING').toUpperCase();
  return status === 'APPROVED';
};

const mergeDoctorUserAndProfile = (docUser, docProfile) => {
  if (!docUser && !docProfile) return null;
  const base = docUser ? (docUser.toJSON ? docUser.toJSON() : { ...docUser }) : {};
  const profDoc = docProfile ? (docProfile.toJSON ? docProfile.toJSON() : { ...docProfile }) : null;
  const existingProf = base.professionalDetails || {};
  const mergedVerificationStatus = String(
    profDoc?.verificationStatus || base.doctorVerification?.status || (base.accountStatus === 'VERIFIED' ? 'APPROVED' : 'PENDING')
  ).toUpperCase();

  return {
    ...base,
    _id: String(base._id || base.id || profDoc?.userId || ''),
    id: String(base._id || base.id || profDoc?.userId || ''),
    userId: String(base._id || base.id || profDoc?.userId || ''),
    doctorProfileId: profDoc ? String(profDoc._id || profDoc.id) : null,
    doctorId: profDoc?.doctorId || base.roleId || '',
    name: profDoc?.fullName || base.name || base.fullName || 'Doctor',
    fullName: profDoc?.fullName || base.fullName || base.name || 'Doctor',
    email: profDoc?.email || base.email || '',
    phone: profDoc?.phone || base.phone || '',
    role: 'DOCTOR',
    onboarded: base.onboarded !== undefined ? Boolean(base.onboarded) : profDoc?.onboarded !== undefined ? Boolean(profDoc.onboarded) : true,
    onboardingStep: base.onboardingStep || profDoc?.onboardingStep || 'COMPLETED',
    professionalDetails: {
      ...existingProf,
      specialization: profDoc?.specialization || existingProf.specialization || '',
      qualifications: profDoc?.qualification || existingProf.qualifications || existingProf.qualification || '',
      experienceYears: Number(profDoc?.experience ?? existingProf.experienceYears ?? existingProf.experience ?? 0),
      clinicName: profDoc?.clinicName || existingProf.clinicName || '',
      clinicAddress: profDoc?.clinicAddress || existingProf.clinicAddress || '',
      city: profDoc?.city || existingProf.city || '',
      state: profDoc?.state || existingProf.state || '',
      pincode: profDoc?.pincode || existingProf.pincode || '',
      location: profDoc?.location || existingProf.location || null,
      consultationFee: Number(profDoc?.consultationFee ?? existingProf.consultationFee ?? 500),
      consultationTypes: Array.isArray(profDoc?.consultationTypes) && profDoc.consultationTypes.length > 0
        ? profDoc.consultationTypes
        : existingProf.consultationTypes,
      availableDays: Array.isArray(profDoc?.availableDays) && profDoc.availableDays.length > 0
        ? profDoc.availableDays
        : existingProf.availableDays,
      availableSlots: Array.isArray(profDoc?.availableSlots) && profDoc.availableSlots.length > 0
        ? profDoc.availableSlots
        : existingProf.availableSlots,
      availabilityText: profDoc?.availabilityText || existingProf.availabilityText || '',
      slotDurationMinutes: Number(profDoc?.slotDurationMinutes ?? existingProf.slotDurationMinutes ?? DEFAULT_SLOT_DURATION_MINUTES),
      availabilitySchedule: profDoc?.availabilitySchedule || existingProf.availabilitySchedule || null,
      blockedDates: Array.isArray(profDoc?.blockedDates)
        ? profDoc.blockedDates
        : Array.isArray(existingProf.blockedDates)
          ? existingProf.blockedDates
          : [],
      about: profDoc?.about || existingProf.about || '',
      languages: Array.isArray(profDoc?.languages) && profDoc.languages.length > 0
        ? profDoc.languages
        : existingProf.languages,
      nmcRegistrationNumber: profDoc?.medicalRegistrationNumber || existingProf.nmcRegistrationNumber || '',
      stateMedicalCouncil: profDoc?.registrationAuthority || existingProf.stateMedicalCouncil || '',
      avatarUrl: profDoc?.avatarUrl || existingProf.avatarUrl || base.avatarUrl || ''
    },
    verificationStatus: mergedVerificationStatus,
    doctorVerification: {
      ...(base.doctorVerification || {}),
      status: mergedVerificationStatus,
      nmcRegistrationNumber: profDoc?.medicalRegistrationNumber || base.doctorVerification?.nmcRegistrationNumber || existingProf.nmcRegistrationNumber || '',
      stateMedicalCouncil: profDoc?.registrationAuthority || base.doctorVerification?.stateMedicalCouncil || existingProf.stateMedicalCouncil || '',
      verifiedAt: profDoc?.approvedAt ?? base.doctorVerification?.verifiedAt ?? null,
      verifiedBy: profDoc?.approvedBy ?? base.doctorVerification?.verifiedBy ?? '',
      verifiedByName: profDoc?.approvedByName ?? base.doctorVerification?.verifiedByName ?? '',
      rejectionReason: profDoc?.rejectionReason ?? base.doctorVerification?.rejectionReason ?? '',
      requestedInfoReason: profDoc?.requestedInfoReason ?? base.doctorVerification?.requestedInfoReason ?? '',
      infoRequestedAt: profDoc?.infoRequestedAt ?? base.doctorVerification?.infoRequestedAt ?? null,
      submittedForVerification: Boolean(
        base.doctorVerification?.submittedForVerification || profDoc?.submittedForVerificationAt || docUser?.onboarded !== false
      ),
      submittedAt: profDoc?.submittedForVerificationAt ?? base.doctorVerification?.submittedAt ?? null,
      verificationDocuments:
        Array.isArray(profDoc?.verificationDocuments) && profDoc.verificationDocuments.length > 0
          ? profDoc.verificationDocuments
          : Array.isArray(base.doctorVerification?.verificationDocuments)
            ? base.doctorVerification.verificationDocuments
            : [],
      verificationHistory: Array.isArray(profDoc?.verificationHistory) && profDoc.verificationHistory.length > 0
        ? profDoc.verificationHistory
        : (base.doctorVerification?.verificationHistory || [])
    }
  };
};

const loadAllMergedDoctors = async () => {
  const [doctorUsersRaw, doctorProfiles] = await Promise.all([
    MongoDb.users.find({ $or: [{ role: 'DOCTOR' }, { roles: 'DOCTOR' }] }),
    MongoDb.doctors.find({})
  ]);
  const doctorUsers = (doctorUsersRaw || []).filter((u) => getUserRoles(u).includes('DOCTOR'));
  const profByUserId = new Map((doctorProfiles || []).map((d) => [String(d.userId), d]));
  const seenUserIds = new Set();
  const merged = [];

  for (const docUser of doctorUsers) {
    const uid = String(docUser._id || docUser.id);
    seenUserIds.add(uid);
    merged.push(mergeDoctorUserAndProfile(docUser, profByUserId.get(uid) || null));
  }

  for (const prof of doctorProfiles || []) {
    const uid = String(prof.userId || '');
    if (!uid || seenUserIds.has(uid)) continue;
    merged.push(mergeDoctorUserAndProfile(null, prof));
  }

  return merged;
};

const resolveDoctorRecord = async (id) => {
  if (!id) return { docUser: null, docProfile: null, merged: null };
  let docUser = await MongoDb.users.findById(String(id));
  let docProfile = null;

  if (docUser && getUserRoles(docUser).includes('DOCTOR')) {
    docProfile = await MongoDb.doctors.findOne({ userId: String(docUser._id || docUser.id) });
    return { docUser, docProfile, merged: mergeDoctorUserAndProfile(docUser, docProfile) };
  }

  if (!docUser) {
    docProfile = (await MongoDb.doctors.findById(String(id))) ||
      (await MongoDb.doctors.findOne({ doctorId: String(id) })) ||
      (await MongoDb.doctors.findOne({ userId: String(id) }));
    if (docProfile?.userId) {
      docUser = await MongoDb.users.findById(String(docProfile.userId));
    }
    if (!docUser) {
      docUser = await MongoDb.users.findOne({ roleId: String(id), role: 'DOCTOR' });
      if (docUser && !docProfile) {
        docProfile = await MongoDb.doctors.findOne({ userId: String(docUser._id || docUser.id) });
      }
    }
  }

  if (!docUser || !getUserRoles(docUser).includes('DOCTOR')) {
    return { docUser: null, docProfile: null, merged: null };
  }

  return { docUser, docProfile, merged: mergeDoctorUserAndProfile(docUser, docProfile) };
};

const formatPublicDoctor = (user) => {
  const prof = user.professionalDetails || {};
  const cTypes = Array.isArray(prof.consultationTypes) && prof.consultationTypes.length > 0
    ? prof.consultationTypes
    : ['In-Person', 'Video'];
  const normalizedSchedule =
    prof.availabilitySchedule && typeof prof.availabilitySchedule === 'object' && prof.availabilitySchedule.openingTime
      ? validateAndNormalizeAvailabilitySchedule(prof.availabilitySchedule, prof.availabilitySchedule).schedule ||
        buildDefaultAvailabilitySchedule()
      : null;
  const derivedFromSchedule = normalizedSchedule ? deriveLegacySummaryFields(normalizedSchedule) : null;
  const availDays = Array.isArray(prof.availableDays) && prof.availableDays.length > 0
    ? prof.availableDays
    : derivedFromSchedule?.availableDays || DEFAULT_DOCTOR_DAYS;
  const availSlots = Array.isArray(prof.availableSlots) && prof.availableSlots.length > 0
    ? prof.availableSlots
    : derivedFromSchedule?.availableSlots || [];
  const blockedDates = Array.isArray(prof.blockedDates)
    ? prof.blockedDates
    : Array.isArray(user.blockedDates)
      ? user.blockedDates
      : [];
  const slotDurationMinutes = Number(
    normalizedSchedule?.slotDurationMinutes || prof.slotDurationMinutes || DEFAULT_SLOT_DURATION_MINUTES
  );

  return {
    id: String(user._id || user.id),
    userId: String(user.userId || user._id || user.id),
    doctorProfileId: user.doctorProfileId || null,
    doctorId: user.doctorId || user.roleId || '',
    roleId: user.roleId || '',
    name: user.name,
    fullName: user.fullName || user.name,
    avatarUrl: user.avatarUrl || prof.avatarUrl || '',
    qualifications: prof.qualifications || prof.qualification || (user.onboarded === false ? '' : 'MBBS'),
    qualification: prof.qualifications || prof.qualification || (user.onboarded === false ? '' : 'MBBS'),
    specialization: prof.specialization || (user.onboarded === false ? '' : 'General Physician'),
    experienceYears: Number(prof.experienceYears ?? prof.experience ?? 0),
    experience: Number(prof.experienceYears ?? prof.experience ?? 0),
    clinicName: prof.clinicName || '',
    clinicAddress: prof.clinicAddress || prof.location || '',
    city: prof.city || '',
    state: prof.state || '',
    pincode: prof.pincode || '',
    location: prof.location || null,
    consultationFee: Number(prof.consultationFee ?? prof.fee ?? 500),
    consultationTypes: cTypes,
    availableDays: availDays,
    availableSlots: availSlots,
    availabilityText:
      prof.availabilityText ||
      derivedFromSchedule?.availabilityText ||
      `${availDays.join(', ')} (${availSlots[0] || '9:00 AM'} - ${availSlots[availSlots.length - 1] || '8:00 PM'})`,
    slotDurationMinutes,
    availabilitySchedule: normalizedSchedule,
    blockedDates,
    timezone: IST_TIMEZONE,
    about: prof.about || '',
    languages: Array.isArray(prof.languages) && prof.languages.length > 0 ? prof.languages : ['English'],
    nmcRegistrationNumber: user.doctorVerification?.nmcRegistrationNumber || prof.nmcRegistrationNumber || '',
    medicalRegistrationNumber: user.doctorVerification?.nmcRegistrationNumber || prof.nmcRegistrationNumber || '',
    stateMedicalCouncil: user.doctorVerification?.stateMedicalCouncil || prof.stateMedicalCouncil || '',
    registrationAuthority: user.doctorVerification?.stateMedicalCouncil || prof.stateMedicalCouncil || '',
    approvedAt: user.doctorVerification?.verifiedAt || null,
    approvedBy: user.doctorVerification?.verifiedBy || '',
    approvedByName: user.doctorVerification?.verifiedByName || '',
    rejectionReason: user.doctorVerification?.rejectionReason || '',
    onboarded: user.onboarded !== undefined ? Boolean(user.onboarded) : true,
    onboardingStep: user.onboardingStep || 'COMPLETED',
    isVerified: isDoctorApproved(user),
    verificationStatus: user.verificationStatus || user.doctorVerification?.status || 'PENDING'
  };
};

const computeSlotsForDate = async (doctorUser, dateStr, options = {}) => {
  const doctorId = String(doctorUser._id || doctorUser.id);
  const existingAppts = Array.isArray(options.existingAppts)
    ? options.existingAppts
    : await MongoDb.appointments.find({
        doctorId,
        date: dateStr
      });

  return buildDoctorAvailabilityForDate({
    doctorUser,
    dateStr,
    existingAppts,
    now: options.now,
    includeAppointmentDetails: Boolean(options.includeAppointmentDetails)
  });
};

// @desc    List all verified/approved doctors (Search & Filter)
// @route   GET /api/doctors
// @access  Public / Patient
const listApprovedDoctors = async (req, res) => {
  try {
    const { search = '', specialization = '', consultationType = '', city = '' } = req.query;
    const allDoctors = await loadAllMergedDoctors();

    const approved = allDoctors
      .filter(isDoctorApproved)
      .map(formatPublicDoctor)
      .filter((doc) => {
        if (specialization && specialization !== 'All') {
          if (doc.specialization.toLowerCase() !== String(specialization).toLowerCase()) return false;
        }
        if (consultationType && consultationType !== 'All') {
          const typesLower = doc.consultationTypes.map((t) => t.toLowerCase());
          if (!typesLower.includes(String(consultationType).toLowerCase())) return false;
        }
        if (city && city.trim()) {
          const c = city.trim().toLowerCase();
          if (!doc.city.toLowerCase().includes(c) && !doc.clinicAddress.toLowerCase().includes(c)) return false;
        }
        if (search && search.trim()) {
          const q = search.trim().toLowerCase();
          const haystack = [
            doc.name,
            doc.specialization,
            doc.qualifications,
            doc.clinicName,
            doc.clinicAddress,
            doc.city
          ].join(' ').toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });

    return res.status(200).json({
      success: true,
      count: approved.length,
      doctors: approved
    });
  } catch (error) {
    console.error('[Doctor Controller List Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to load verified doctors' });
  }
};

// Spherical Haversine calculation (returns distance in km rounded to 1 decimal place)
const haversineDistanceKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Earth's mean radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
};

// @desc    Get nearby verified doctors based on GPS or selected location
// @route   GET /api/doctors/nearby
// @access  Public / Patient
const getNearbyDoctors = async (req, res) => {
  try {
    const {
      latitude,
      longitude,
      lat,
      lng,
      radius = 25,
      specialization = '',
      search = '',
      city = '',
      pincode = ''
    } = req.query;

    const rawLat = latitude ?? lat;
    const rawLng = longitude ?? lng;
    const hasCoordinates =
      rawLat !== undefined &&
      rawLng !== undefined &&
      String(rawLat).trim() !== '' &&
      String(rawLng).trim() !== '';

    let userLat = null;
    let userLng = null;

    if (radius !== undefined && radius !== null && String(radius).trim() !== '') {
      const parsed = Number(radius);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        return res.status(400).json({
          success: false,
          error: 'Invalid radius: radius must be a positive number'
        });
      }
    }

    const parsedRadius = Number(radius);
    const maxRadiusKm = Number.isFinite(parsedRadius)
      ? Math.min(Math.max(parsedRadius, 1), 100)
      : 25;

    if (hasCoordinates) {
      userLat = Number(rawLat);
      userLng = Number(rawLng);
      if (
        !Number.isFinite(userLat) ||
        !Number.isFinite(userLng) ||
        userLat < -90 ||
        userLat > 90 ||
        userLng < -180 ||
        userLng > 180
      ) {
        return res.status(400).json({
          success: false,
          error: 'Invalid coordinates: latitude must be between -90 and 90, longitude between -180 and 180'
        });
      }
    }

    // Fetch merged doctor profiles; when Atlas is connected & GPS coordinates are provided, run 2dsphere $nearSphere first
    let allDoctors = null;
    if (hasCoordinates && isDatabaseConnected()) {
      try {
        const geoProfiles = await Doctor.find({
          verificationStatus: 'APPROVED',
          location: {
            $nearSphere: {
              $geometry: { type: 'Point', coordinates: [userLng, userLat] },
              $maxDistance: maxRadiusKm * 1000
            }
          }
        });
        if (Array.isArray(geoProfiles) && geoProfiles.length > 0) {
          const allMerged = await loadAllMergedDoctors();
          const geoUserIds = new Set(geoProfiles.map((p) => String(p.userId)));
          allDoctors = allMerged.filter((d) => geoUserIds.has(String(d._id || d.id)) || !d.professionalDetails?.location?.coordinates);
        }
      } catch (_) {}
    }
    if (!allDoctors) {
      allDoctors = await loadAllMergedDoctors();
    }

    // Strict security filter: only APPROVED doctors are discoverable
    const approvedDoctors = allDoctors.filter(isDoctorApproved);

    const formattedList = approvedDoctors.map((docUser) => {
      const publicDoc = formatPublicDoctor(docUser);
      const coords = docUser.professionalDetails?.location?.coordinates;
      let distanceKm = null;
      let distanceText = null;

      if (hasCoordinates && Array.isArray(coords) && coords.length >= 2) {
        const [docLng, docLat] = coords;
        if (Number.isFinite(docLat) && Number.isFinite(docLng)) {
          distanceKm = haversineDistanceKm(userLat, userLng, docLat, docLng);
          distanceText = `${distanceKm} km away`;
        }
      }

      return {
        ...publicDoc,
        distanceKm,
        distanceText
      };
    });

    // Apply filtering
    let filtered = formattedList.filter((doc) => {
      if (specialization && specialization !== 'All') {
        if (doc.specialization.toLowerCase() !== String(specialization).toLowerCase()) return false;
      }

      if (city && city.trim()) {
        const c = city.trim().toLowerCase();
        const docCity = (doc.city || '').toLowerCase();
        const docAddr = (doc.clinicAddress || '').toLowerCase();
        const docState = (doc.state || '').toLowerCase();
        if (!docCity.includes(c) && !docAddr.includes(c) && !docState.includes(c)) return false;
      }

      if (pincode && pincode.trim()) {
        const pin = pincode.trim().toLowerCase();
        const docPin = (doc.pincode || '').toLowerCase();
        const docAddr = (doc.clinicAddress || '').toLowerCase();
        if (!docPin.includes(pin) && !docAddr.includes(pin)) return false;
      }

      if (search && search.trim()) {
        const q = search.trim().toLowerCase();
        const haystack = [
          doc.name,
          doc.specialization,
          doc.qualifications,
          doc.clinicName,
          doc.clinicAddress,
          doc.city,
          doc.state,
          doc.pincode
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      // If user provided GPS coordinates and doctor has coordinates, filter out if distance exceeds maxRadiusKm
      if (hasCoordinates && doc.distanceKm !== null && doc.distanceKm > maxRadiusKm) {
        return false;
      }

      return true;
    });

    // Sort: doctors with calculated distance sorted ascending (closest first),
    // followed by doctors without coordinates sorted by experience
    filtered.sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      if (a.distanceKm !== null) return -1;
      if (b.distanceKm !== null) return 1;
      return (b.experienceYears || 0) - (a.experienceYears || 0);
    });

    return res.status(200).json({
      success: true,
      count: filtered.length,
      radiusKm: maxRadiusKm,
      userLocation: hasCoordinates ? { latitude: userLat, longitude: userLng } : null,
      doctors: filtered
    });
  } catch (error) {
    console.error('[Nearby Doctors API Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to retrieve nearby doctors' });
  }
};

// @desc    Get detailed profile of an approved doctor
// @route   GET /api/doctors/:id
// @access  Public / Patient
const getApprovedDoctorById = async (req, res) => {
  try {
    const { id } = req.params;
    const dateStr = req.query.date ? String(req.query.date) : getIstTodayStr();

    if (!isValidDateStr(dateStr)) {
      return res.status(400).json({ success: false, error: 'Date must be a valid YYYY-MM-DD value' });
    }

    const { merged: docUser } = await resolveDoctorRecord(id);

    if (!docUser || !isDoctorApproved(docUser)) {
      return res.status(404).json({
        success: false,
        error: 'Verified doctor profile not found'
      });
    }

    const slotInfo = await computeSlotsForDate(docUser, dateStr);

    return res.status(200).json({
      success: true,
      doctor: formatPublicDoctor(docUser),
      availability: slotInfo
    });
  } catch (error) {
    console.error('[Doctor Controller GetById Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to fetch doctor profile' });
  }
};

// @desc    Get available appointment slots for an approved doctor on a date
// @route   GET /api/doctors/:id/slots?date=YYYY-MM-DD
// @access  Public / Patient
const getDoctorSlotsForDate = async (req, res) => {
  try {
    const { id } = req.params;
    const dateStr = req.query.date ? String(req.query.date) : getIstTodayStr();

    if (!isValidDateStr(dateStr)) {
      return res.status(400).json({ success: false, error: 'Date must be a valid YYYY-MM-DD value' });
    }

    const { merged: docUser } = await resolveDoctorRecord(id);
    if (!docUser || !isDoctorApproved(docUser)) {
      return res.status(404).json({ success: false, error: 'Verified doctor not found' });
    }

    const slotInfo = await computeSlotsForDate(docUser, dateStr);
    return res.status(200).json({
      success: true,
      ...slotInfo
    });
  } catch (error) {
    console.error('[Doctor Controller Slots Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to fetch doctor slots' });
  }
};

// @desc    Get authenticated doctor's own full profile & verification status
// @route   GET /api/doctor/profile
// @access  Private (DOCTOR)
const getOwnDoctorProfile = async (req, res) => {
  try {
    const { merged: docUser } = await resolveDoctorRecord(req.user._id || req.user.id);
    if (!docUser || !getUserRoles(docUser).includes('DOCTOR')) {
      return res.status(403).json({ success: false, error: 'Doctor account required' });
    }

    const profile = formatPublicDoctor(docUser);
    return res.status(200).json({
      success: true,
      profile: {
        ...profile,
        email: docUser.email,
        phone: docUser.phone || '',
        accountStatus: docUser.accountStatus,
        onboarded: docUser.onboarded !== undefined ? Boolean(docUser.onboarded) : true,
        onboardingStep: docUser.onboardingStep || 'COMPLETED',
        doctorVerification: docUser.doctorVerification || { status: 'PENDING' },
        verificationDocuments: docUser.doctorVerification?.verificationDocuments || [],
        isVerified: isDoctorApproved(docUser)
      }
    });
  } catch (error) {
    console.error('[Doctor Own Profile Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to load doctor profile' });
  }
};

// @desc    Update authenticated doctor's own profile & availability
// @route   PUT /api/doctor/profile
// @access  Private (DOCTOR)
const persistDoctorProfileAndSchedule = async ({ docId, docUser, data }) => {
  if (data.name) docUser.name = data.name;
  if (data.phone !== undefined) docUser.phone = data.phone;

  const existingProf = docUser.professionalDetails || {};
  const updatedProf = {
    ...existingProf,
    ...(data.specialization !== undefined ? { specialization: data.specialization } : {}),
    ...(data.qualifications !== undefined ? { qualifications: data.qualifications } : {}),
    ...(data.experienceYears !== undefined ? { experienceYears: data.experienceYears } : {}),
    ...(data.clinicName !== undefined ? { clinicName: data.clinicName } : {}),
    ...(data.clinicAddress !== undefined ? { clinicAddress: data.clinicAddress } : {}),
    ...(data.city !== undefined ? { city: data.city } : {}),
    ...(data.state !== undefined ? { state: data.state } : {}),
    ...(data.pincode !== undefined ? { pincode: data.pincode } : {}),
    ...(data.consultationFee !== undefined ? { consultationFee: data.consultationFee } : {}),
    ...(data.consultationTypes !== undefined ? { consultationTypes: data.consultationTypes } : {}),
    ...(data.availableDays !== undefined ? { availableDays: data.availableDays } : {}),
    ...(data.availableSlots !== undefined ? { availableSlots: data.availableSlots } : {}),
    ...(data.availabilityText !== undefined ? { availabilityText: data.availabilityText } : {}),
    ...(data.slotDurationMinutes !== undefined ? { slotDurationMinutes: data.slotDurationMinutes } : {}),
    ...(data.about !== undefined ? { about: data.about } : {}),
    ...(data.languages !== undefined ? { languages: data.languages } : {}),
    ...(data.nmcRegistrationNumber !== undefined ? { nmcRegistrationNumber: data.nmcRegistrationNumber } : {}),
    ...(data.stateMedicalCouncil !== undefined ? { stateMedicalCouncil: data.stateMedicalCouncil } : {})
  };

  if (data.location?.coordinates && Array.isArray(data.location.coordinates)) {
    updatedProf.location = {
      type: 'Point',
      coordinates: [Number(data.location.coordinates[0]), Number(data.location.coordinates[1])]
    };
  } else if (data.latitude !== undefined && data.longitude !== undefined) {
    updatedProf.location = {
      type: 'Point',
      coordinates: [Number(data.longitude), Number(data.latitude)]
    };
  }

  let nextBlockedDates = data.blockedDates;
  let nextBlockedReasons = data.blockedDateReasons;

  if (data.blockDate) {
    const existingDates = Array.isArray(existingProf.blockedDates) ? [...existingProf.blockedDates] : [];
    const existingReasons =
      existingProf.availabilitySchedule?.blockedDateReasons && typeof existingProf.availabilitySchedule.blockedDateReasons === 'object'
        ? { ...existingProf.availabilitySchedule.blockedDateReasons }
        : {};
    const dt = typeof data.blockDate === 'string' ? data.blockDate.trim() : String(data.blockDate?.date || '').trim();
    const rsn = typeof data.blockDate === 'object' && data.blockDate?.reason ? String(data.blockDate.reason).trim() : '';
    if (!existingDates.includes(dt)) existingDates.push(dt);
    if (rsn) existingReasons[dt] = rsn;
    nextBlockedDates = existingDates;
    nextBlockedReasons = existingReasons;
  } else if (data.unblockDate) {
    const targetDt = String(data.unblockDate).trim();
    const existingDates = Array.isArray(existingProf.blockedDates) ? [...existingProf.blockedDates] : [];
    const existingReasons =
      existingProf.availabilitySchedule?.blockedDateReasons && typeof existingProf.availabilitySchedule.blockedDateReasons === 'object'
        ? { ...existingProf.availabilitySchedule.blockedDateReasons }
        : {};
    nextBlockedDates = existingDates.filter((d) => d !== targetDt);
    delete existingReasons[targetDt];
    nextBlockedReasons = existingReasons;
  }

  const hasStructuredUpdate = Boolean(
    data.availabilitySchedule ||
      nextBlockedDates !== undefined ||
      nextBlockedReasons !== undefined ||
      (existingProf.availabilitySchedule &&
        (data.slotDurationMinutes !== undefined ||
          (data.availableDays !== undefined && (!data.availableSlots || data.availableSlots.length === 0))))
  );

  if (hasStructuredUpdate) {
    const scheduleSeed = data.availabilitySchedule
      ? { ...data.availabilitySchedule }
      : {
          ...(data.availableDays !== undefined ? { workingDays: data.availableDays } : {}),
          ...(data.slotDurationMinutes !== undefined ? { slotDurationMinutes: data.slotDurationMinutes } : {})
        };
    const scheduleCheck = validateAndNormalizeAvailabilitySchedule(
      scheduleSeed,
      existingProf.availabilitySchedule || null,
      {
        slotDurationMinutes: data.slotDurationMinutes,
        blockedDates: nextBlockedDates,
        blockedDateReasons: nextBlockedReasons,
        existingBlockedDates: Array.isArray(existingProf.blockedDates) ? existingProf.blockedDates : []
      }
    );
    if (scheduleCheck.error) {
      return { error: scheduleCheck.error };
    }
    updatedProf.availabilitySchedule = scheduleCheck.schedule;
    updatedProf.blockedDates = scheduleCheck.blockedDates;
    const derived = deriveLegacySummaryFields(scheduleCheck.schedule);
    updatedProf.availableDays = derived.availableDays;
    updatedProf.availableSlots = derived.availableSlots;
    updatedProf.slotDurationMinutes = derived.slotDurationMinutes;
    updatedProf.availabilityText = data.availabilityText || derived.availabilityText;
  }

  docUser.professionalDetails = updatedProf;
  if (typeof docUser.markModified === 'function') {
    docUser.markModified('professionalDetails');
  }

  if (data.onboardingStep !== undefined) {
    docUser.onboardingStep = data.onboardingStep;
  }
  if (data.onboarded !== undefined) {
    docUser.onboarded = Boolean(data.onboarded);
  }

  const sanitizedDocs = Array.isArray(data.verificationDocuments)
    ? data.verificationDocuments
        .slice(0, 10)
        .filter((d) => d && typeof d === 'object')
        .map((d, idx) => ({
          id: String(d.id || `doc_${Date.now()}_${idx}`),
          name: String(d.name || d.fileName || `Credential ${idx + 1}`).trim().slice(0, 160),
          type: String(d.type || 'Medical Registration Certificate').trim().slice(0, 80),
          mimeType: String(d.mimeType || '').trim().slice(0, 80),
          sizeBytes: Number(d.sizeBytes) || 0,
          documentNumber: String(d.documentNumber || '').trim().slice(0, 80),
          dataUrl: typeof d.dataUrl === 'string' && d.dataUrl.startsWith('data:') ? d.dataUrl : '',
          uploadedAt: d.uploadedAt || new Date().toISOString()
        }))
    : undefined;

  // Never allow self-approval; update registration metadata while preserving verification status
  const currentVerif = docUser.doctorVerification || { status: 'PENDING' };
  docUser.doctorVerification = {
    ...currentVerif,
    status: currentVerif.status || 'PENDING',
    ...(data.nmcRegistrationNumber !== undefined ? { nmcRegistrationNumber: data.nmcRegistrationNumber } : {}),
    ...(data.stateMedicalCouncil !== undefined ? { stateMedicalCouncil: data.stateMedicalCouncil } : {}),
    ...(sanitizedDocs !== undefined ? { verificationDocuments: sanitizedDocs } : {})
  };
  if (typeof docUser.markModified === 'function') {
    docUser.markModified('doctorVerification');
  }

  await docUser.save();

  // Sync unified doctors collection profile (never self-approving)
  const doctorSyncFields = {
    ...(data.name ? { fullName: data.name } : {}),
    ...(data.phone !== undefined ? { phone: data.phone } : {}),
    ...(data.onboardingStep !== undefined ? { onboardingStep: data.onboardingStep } : {}),
    ...(data.onboarded !== undefined ? { onboarded: Boolean(data.onboarded) } : {}),
    ...(sanitizedDocs !== undefined ? { verificationDocuments: sanitizedDocs } : {}),
    ...(updatedProf.specialization !== undefined ? { specialization: updatedProf.specialization } : {}),
    ...(updatedProf.qualifications !== undefined ? { qualification: updatedProf.qualifications } : {}),
    ...(updatedProf.experienceYears !== undefined ? { experience: updatedProf.experienceYears } : {}),
    ...(updatedProf.clinicName !== undefined ? { clinicName: updatedProf.clinicName } : {}),
    ...(updatedProf.clinicAddress !== undefined ? { clinicAddress: updatedProf.clinicAddress } : {}),
    ...(updatedProf.city !== undefined ? { city: updatedProf.city } : {}),
    ...(updatedProf.state !== undefined ? { state: updatedProf.state } : {}),
    ...(updatedProf.pincode !== undefined ? { pincode: updatedProf.pincode } : {}),
    ...(updatedProf.location ? { location: updatedProf.location } : {}),
    ...(updatedProf.consultationFee !== undefined ? { consultationFee: updatedProf.consultationFee } : {}),
    ...(updatedProf.consultationTypes !== undefined ? { consultationTypes: updatedProf.consultationTypes } : {}),
    ...(updatedProf.availableDays !== undefined ? { availableDays: updatedProf.availableDays } : {}),
    ...(updatedProf.availableSlots !== undefined ? { availableSlots: updatedProf.availableSlots } : {}),
    ...(updatedProf.availabilityText !== undefined ? { availabilityText: updatedProf.availabilityText } : {}),
    ...(updatedProf.slotDurationMinutes !== undefined ? { slotDurationMinutes: updatedProf.slotDurationMinutes } : {}),
    ...(updatedProf.availabilitySchedule !== undefined ? { availabilitySchedule: updatedProf.availabilitySchedule } : {}),
    ...(updatedProf.blockedDates !== undefined ? { blockedDates: updatedProf.blockedDates } : {}),
    ...(updatedProf.about !== undefined ? { about: updatedProf.about } : {}),
    ...(updatedProf.languages !== undefined ? { languages: updatedProf.languages } : {}),
    ...(updatedProf.nmcRegistrationNumber !== undefined ? { medicalRegistrationNumber: updatedProf.nmcRegistrationNumber } : {}),
    ...(updatedProf.stateMedicalCouncil !== undefined ? { registrationAuthority: updatedProf.stateMedicalCouncil } : {})
  };
  await MongoDb.doctors
    .findOneAndUpdate(
      { userId: String(docId) },
      {
        $set: doctorSyncFields,
        $setOnInsert: {
          userId: String(docId),
          doctorId: docUser.roleId || '',
          email: docUser.email || '',
          verificationStatus: docUser.doctorVerification?.status || 'PENDING'
        }
      },
      { upsert: true }
    )
    .catch(() => {});

  return { docUser, updatedProf };
};

// @desc    Update authenticated doctor's own profile & availability
// @route   PUT /api/doctor/profile
// @access  Private (DOCTOR)
const updateOwnDoctorProfile = async (req, res) => {
  try {
    const parsed = doctorProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      const issues = parsed.error.issues || [];
      return res.status(400).json({
        success: false,
        error: issues[0]?.message || 'Invalid doctor profile update payload',
        details: issues
      });
    }

    const docId = String(req.user._id || req.user.id);
    const docUser = await MongoDb.users.findById(docId);
    if (!docUser || !getUserRoles(docUser).includes('DOCTOR')) {
      return res.status(403).json({ success: false, error: 'Doctor account required' });
    }

    const data = parsed.data;
    const saved = await persistDoctorProfileAndSchedule({ docId, docUser, data });
    if (saved.error) {
      return res.status(400).json({ success: false, error: saved.error });
    }

    await recordAuditLog({
      actorId: docId,
      actorRole: 'DOCTOR',
      action: 'DOCTOR_PROFILE_UPDATED',
      targetType: 'User',
      targetId: docId,
      details: { updatedFields: Object.keys(data) },
      req
    });

    const formatted = formatPublicDoctor(saved.docUser);
    return res.status(200).json({
      success: true,
      message: 'Doctor profile updated successfully',
      user: saved.docUser.toAuthJSON(),
      profile: {
        ...formatted,
        email: saved.docUser.email,
        phone: saved.docUser.phone || '',
        accountStatus: saved.docUser.accountStatus,
        doctorVerification: saved.docUser.doctorVerification
      }
    });
  } catch (error) {
    console.error('[Doctor Update Profile Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to update doctor profile' });
  }
};

// @desc    Update doctor's availability schedule & blocked dates (preserves existing appointments)
// @route   PUT /api/doctor/availability
// @access  Private (DOCTOR)
const updateOwnDoctorAvailability = async (req, res) => {
  try {
    const parsed = doctorProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      const issues = parsed.error.issues || [];
      return res.status(400).json({
        success: false,
        error: issues[0]?.message || 'Invalid availability schedule payload',
        details: issues
      });
    }

    const docId = String(req.user._id || req.user.id);
    const docUser = await MongoDb.users.findById(docId);
    if (!docUser || !getUserRoles(docUser).includes('DOCTOR')) {
      return res.status(403).json({ success: false, error: 'Doctor account required' });
    }

    const data = parsed.data;
    const saved = await persistDoctorProfileAndSchedule({ docId, docUser, data });
    if (saved.error) {
      return res.status(400).json({ success: false, error: saved.error });
    }

    await recordAuditLog({
      actorId: docId,
      actorRole: 'DOCTOR',
      action: 'DOCTOR_AVAILABILITY_UPDATED',
      targetType: 'User',
      targetId: docId,
      details: {
        workingDays: saved.updatedProf.availableDays,
        blockedDates: saved.updatedProf.blockedDates || []
      },
      req
    });

    const formatted = formatPublicDoctor(saved.docUser);
    const reasons = formatted.availabilitySchedule?.blockedDateReasons || {};
    const blockedDateDetails = (formatted.blockedDates || []).map((dt) => ({
      date: dt,
      reason: reasons[dt] || ''
    }));

    return res.status(200).json({
      success: true,
      message: 'Availability schedule updated. Existing confirmed appointments have been preserved.',
      availabilitySchedule: formatted.availabilitySchedule,
      blockedDates: formatted.blockedDates || [],
      blockedDateDetails,
      profile: {
        ...formatted,
        email: saved.docUser.email,
        phone: saved.docUser.phone || '',
        accountStatus: saved.docUser.accountStatus,
        doctorVerification: saved.docUser.doctorVerification
      }
    });
  } catch (error) {
    console.error('[Doctor Update Availability Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to update availability schedule' });
  }
};

// @desc    Get authenticated doctor's schedule, daily slots, breaks, weekly schedule, and calendar view
// @route   GET /api/doctor/schedule?date=YYYY-MM-DD&month=YYYY-MM
// @access  Private (DOCTOR)
const getOwnDoctorSchedule = async (req, res) => {
  try {
    const doctorId = String(req.user._id || req.user.id);
    const { docUser, merged } = await resolveDoctorRecord(doctorId);
    if (!docUser || !getUserRoles(docUser).includes('DOCTOR')) {
      return res.status(403).json({ success: false, error: 'Doctor account required' });
    }

    const istToday = getIstTodayStr();
    const selectedDate = req.query.date ? String(req.query.date).trim() : istToday;
    if (!isValidDateStr(selectedDate)) {
      return res.status(400).json({ success: false, error: 'date query must be a valid YYYY-MM-DD string' });
    }

    const monthParam = req.query.month ? String(req.query.month).trim() : selectedDate.slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)) {
      return res.status(400).json({ success: false, error: 'month query must be in YYYY-MM format' });
    }

    const activeDoc = merged || docUser;
    const prof = activeDoc.professionalDetails || {};
    const appointments = await MongoDb.appointments.find({ doctorId });
    const apptsJson = appointments.map((a) => (a.toJSON ? a.toJSON() : a));

    const selectedDay = buildDoctorAvailabilityForDate({
      doctorUser: activeDoc,
      dateStr: selectedDate,
      existingAppts: apptsJson,
      includeAppointmentDetails: true
    });

    const todayAvailability =
      selectedDate === istToday
        ? selectedDay
        : buildDoctorAvailabilityForDate({
            doctorUser: activeDoc,
            dateStr: istToday,
            existingAppts: apptsJson,
            includeAppointmentDetails: true
          });

    const weeklyOverview = Array.from({ length: 7 }, (_, i) => {
      const dateStr = addDaysToDateStr(istToday, i);
      return buildDoctorAvailabilityForDate({
        doctorUser: activeDoc,
        dateStr,
        existingAppts: apptsJson,
        includeAppointmentDetails: true
      });
    });

    const [calYear, calMonth] = monthParam.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(calYear, calMonth, 0)).getUTCDate();
    const calendarDays = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateStr = `${monthParam}-${String(day).padStart(2, '0')}`;
      const dayAvail = buildDoctorAvailabilityForDate({
        doctorUser: activeDoc,
        dateStr,
        existingAppts: apptsJson,
        includeAppointmentDetails: false
      });
      calendarDays.push({
        date: dateStr,
        dayOfMonth: day,
        dayName: dayAvail.dayName || getDayAbbrev(dateStr),
        isToday: dateStr === istToday,
        isPast: dayAvail.isDatePast,
        scheduleOpen: dayAvail.scheduleOpen,
        isWeeklyOff: dayAvail.isWeeklyOff,
        isBlockedDate: dayAvail.isBlockedDate,
        blockedReason: dayAvail.blockedReason,
        totalGenerated: dayAvail.summary.totalGenerated,
        availableCount: dayAvail.summary.available,
        bookedCount: dayAvail.summary.booked,
        completedCount: dayAvail.summary.completed,
        preservedOutsideSchedule: dayAvail.summary.preservedOutsideSchedule
      });
    }

    const scheduleObj =
      prof.availabilitySchedule && prof.availabilitySchedule.openingTime
        ? prof.availabilitySchedule
        : buildDefaultAvailabilitySchedule({
            slotDurationMinutes: prof.slotDurationMinutes || DEFAULT_SLOT_DURATION_MINUTES,
            workingDays: Array.isArray(prof.availableDays) && prof.availableDays.length > 0 ? prof.availableDays : WEEKDAYS.slice(0, 6)
          });
    const blockedDates = Array.isArray(prof.blockedDates) ? prof.blockedDates : [];
    const blockedReasons = scheduleObj.blockedDateReasons || {};
    const blockedDateDetails = blockedDates.map((dt) => ({
      date: dt,
      reason: blockedReasons[dt] || ''
    }));

    return res.status(200).json({
      success: true,
      timezone: IST_TIMEZONE,
      istToday,
      selectedDate,
      calendarMonth: monthParam,
      hasConfiguredSchedule: Boolean(prof.availabilitySchedule?.openingTime),
      availabilitySchedule: scheduleObj,
      blockedDates,
      blockedDateDetails,
      selectedDay,
      todayAvailability,
      weeklyOverview,
      calendarDays
    });
  } catch (error) {
    console.error('[Doctor Schedule Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to load doctor schedule' });
  }
};

// @desc    Doctor Dashboard KPI stats, appointments, and shared report counts
// @route   GET /api/doctor/dashboard
// @access  Private (DOCTOR)
const getDoctorDashboard = async (req, res) => {
  try {
    const doctorId = String(req.user._id || req.user.id);
    const { docUser, merged } = await resolveDoctorRecord(doctorId);
    if (!docUser || !getUserRoles(docUser).includes('DOCTOR')) {
      return res.status(403).json({ success: false, error: 'Doctor account required' });
    }

    const appointments = await MongoDb.appointments.find({ doctorId });
    const today = getIstTodayStr();

    const apptsJson = appointments.map((a) => (a.toJSON ? a.toJSON() : a));
    const stats = {
      total: apptsJson.length,
      pending: apptsJson.filter((a) => a.status === 'Pending').length,
      confirmed: apptsJson.filter((a) => a.status === 'Confirmed').length,
      completed: apptsJson.filter((a) => a.status === 'Completed').length,
      rejected: apptsJson.filter((a) => a.status === 'Rejected').length,
      cancelled: apptsJson.filter((a) => a.status === 'Cancelled').length,
      upcoming: apptsJson.filter((a) => ['Pending', 'Confirmed', 'Upcoming', 'In Consultation'].includes(a.status) && String(a.date) >= today).length
    };

    const sharedReports = await MongoDb.medicalReports.find({
      'sharedWithDoctors.doctorId': doctorId
    });

    const activeDoc = merged || docUser;
    const todayAvailability = buildDoctorAvailabilityForDate({
      doctorUser: activeDoc,
      dateStr: today,
      existingAppts: apptsJson,
      includeAppointmentDetails: true
    });

    return res.status(200).json({
      success: true,
      timezone: IST_TIMEZONE,
      istToday: today,
      stats,
      appointments: apptsJson,
      sharedReportsCount: sharedReports.length,
      verificationStatus: activeDoc.verificationStatus || activeDoc.doctorVerification?.status || 'PENDING',
      isVerified: isDoctorApproved(activeDoc),
      doctorProfile: formatPublicDoctor(activeDoc),
      todayAvailability
    });
  } catch (error) {
    console.error('[Doctor Dashboard Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to load doctor dashboard' });
  }
};

// @desc    Get ONLY medical reports explicitly shared by a patient with this doctor
// @route   GET /api/doctor/patients/:patientId/shared-records
// @access  Private (DOCTOR)
const getSharedRecordsForPatient = async (req, res) => {
  try {
    const doctorId = String(req.user._id || req.user.id);
    const { patientId } = req.params;

    const reports = await MongoDb.medicalReports.find({
      patientId: String(patientId),
      'sharedWithDoctors.doctorId': doctorId
    });

    return res.status(200).json({
      success: true,
      count: reports.length,
      reports
    });
  } catch (error) {
    console.error('[Doctor Shared Records Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to fetch shared patient records' });
  }
};

// @desc    Admin: List all doctors with verification statuses
// @route   GET /api/admin/doctors
// @access  Private (ADMIN)
const adminListDoctors = async (req, res) => {
  try {
    const doctors = await loadAllMergedDoctors();
    const list = doctors.map((d) => ({
      ...formatPublicDoctor(d),
      email: d.email,
      phone: d.phone || '',
      accountStatus: d.accountStatus,
      doctorVerification: d.doctorVerification || { status: 'PENDING' },
      createdAt: d.createdAt
    }));

    return res.status(200).json({
      success: true,
      count: list.length,
      doctors: list
    });
  } catch (error) {
    console.error('[Admin List Doctors Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to list doctors' });
  }
};

// @desc    Admin: Approve or Reject a doctor account
// @route   PATCH /api/admin/doctors/:id/verify
// @access  Private (ADMIN)
const adminVerifyDoctor = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, notes = '' } = req.body;
    const nextStatus = String(status || '').toUpperCase();

    if (!['APPROVED', 'REJECTED', 'PENDING', 'INFO_REQUESTED'].includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        error: 'Verification status must be APPROVED, REJECTED, INFO_REQUESTED, or PENDING'
      });
    }

    const { docUser, docProfile } = await resolveDoctorRecord(id);
    if (!docUser || docUser.role !== 'DOCTOR') {
      return res.status(404).json({ success: false, error: 'Doctor account not found' });
    }

    const existingVerif = docUser.doctorVerification || {};
    const existingHistory = Array.isArray(docProfile?.verificationHistory) && docProfile.verificationHistory.length > 0
      ? docProfile.verificationHistory
      : Array.isArray(existingVerif.verificationHistory)
        ? existingVerif.verificationHistory
        : [];

    const reviewEntry = {
      status: nextStatus,
      notes: String(notes || '').trim(),
      reviewedBy: String(req.user._id || req.user.id),
      reviewedByName: req.user.name || 'Admin',
      reviewedAt: new Date()
    };

    const nextHistory = [...existingHistory, reviewEntry];
    const verifiedAt = nextStatus === 'APPROVED' ? new Date() : null;
    const verifiedById = nextStatus === 'APPROVED' ? String(req.user._id || req.user.id) : '';
    const verifiedByName = nextStatus === 'APPROVED' ? (req.user.name || 'Admin') : '';
    const rejectionReason = nextStatus === 'REJECTED' ? String(notes || 'Verification rejected') : '';
    const requestedInfoReason = nextStatus === 'INFO_REQUESTED' ? String(notes || 'Additional verification details required') : '';
    const infoRequestedAt = nextStatus === 'INFO_REQUESTED' ? new Date() : existingVerif.infoRequestedAt || null;

    docUser.doctorVerification = {
      ...existingVerif,
      status: nextStatus,
      verifiedAt,
      verifiedBy: String(req.user._id || req.user.id),
      verifiedByName: req.user.name || 'Admin',
      rejectionReason,
      requestedInfoReason,
      infoRequestedAt,
      verificationHistory: nextHistory
    };
    const docRoles = Array.isArray(docUser.roles) && docUser.roles.length > 0 ? [...docUser.roles] : [String(docUser.role || 'DOCTOR').toUpperCase()];
    if (!docRoles.includes('DOCTOR')) docRoles.push('DOCTOR');
    docUser.roles = docRoles;
    docUser.roleStatuses = {
      ...(docUser.roleStatuses && typeof docUser.roleStatuses === 'object' ? docUser.roleStatuses : {}),
      DOCTOR: nextStatus
    };
    const isMultiRoleUser = docRoles.some((r) => r !== 'DOCTOR');
    if (!isMultiRoleUser) {
      docUser.accountStatus =
        nextStatus === 'APPROVED'
          ? 'VERIFIED'
          : nextStatus === 'REJECTED'
            ? 'REJECTED'
            : nextStatus === 'INFO_REQUESTED'
              ? 'INFO_REQUESTED'
              : 'PENDING_VERIFICATION';
    } else if (docUser.accountStatus !== 'SUSPENDED') {
      docUser.accountStatus = 'ACTIVE';
    }

    if (typeof docUser.markModified === 'function') {
      docUser.markModified('doctorVerification');
      docUser.markModified('roles');
      docUser.markModified('roleStatuses');
    }

    await docUser.save();

    const prof = docUser.professionalDetails || {};
    const updatedDocProfile = await MongoDb.doctors
      .findOneAndUpdate(
        { userId: String(docUser._id || docUser.id) },
        {
          $set: {
            verificationStatus: nextStatus,
            approvedAt: verifiedAt,
            approvedBy: verifiedById,
            approvedByName: verifiedByName,
            rejectionReason,
            requestedInfoReason,
            infoRequestedAt,
            verificationHistory: nextHistory
          },
          $setOnInsert: {
            userId: String(docUser._id || docUser.id),
            doctorId: docUser.roleId || '',
            fullName: docUser.name || '',
            email: docUser.email || '',
            phone: docUser.phone || '',
            specialization: prof.specialization || 'General Physician',
            qualification: prof.qualifications || '',
            medicalRegistrationNumber: prof.nmcRegistrationNumber || existingVerif.nmcRegistrationNumber || '',
            registrationAuthority: prof.stateMedicalCouncil || existingVerif.stateMedicalCouncil || 'State Medical Council',
            experience: Number(prof.experienceYears ?? 0),
            consultationFee: Number(prof.consultationFee ?? 500),
            clinicName: prof.clinicName || '',
            clinicAddress: prof.clinicAddress || ''
          }
        },
        { upsert: true }
      )
      .catch(() => null);

    const mergedAfter = mergeDoctorUserAndProfile(docUser, updatedDocProfile);

    await MongoDb.platformNotifications.create({
      title: `Doctor Verification Update: ${nextStatus.replace('_', ' ')}`,
      message:
        nextStatus === 'APPROVED'
          ? `Dr. ${docUser.name}'s credentials have been approved and listed in Patient Find Doctor.`
          : nextStatus === 'INFO_REQUESTED'
            ? `Additional verification information requested from Dr. ${docUser.name}${notes ? `: ${notes}` : '.'}`
            : `Doctor verification for Dr. ${docUser.name} was marked ${nextStatus}${notes ? `: ${notes}` : '.'}`,
      type: 'VERIFICATION',
      targetAudience: 'USER',
      targetUserId: String(docUser._id || docUser.id),
      createdBy: String(req.user._id || req.user.id)
    }).catch(() => {});

    await recordAuditLog({
      actorId: req.user._id || req.user.id,
      actorRole: req.user.role,
      action: 'DOCTOR_VERIFICATION_UPDATED',
      targetType: 'User',
      targetId: String(docUser._id || docUser.id),
      details: { status: nextStatus, notes },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Doctor verification status updated to ${nextStatus}`,
      doctor: {
        ...formatPublicDoctor(mergedAfter || docUser),
        accountStatus: docUser.accountStatus,
        doctorVerification: (mergedAfter || docUser).doctorVerification
      }
    });
  } catch (error) {
    console.error('[Admin Verify Doctor Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to update doctor verification' });
  }
};

// @desc    Admin: List all registered platform users with status
// @route   GET /api/admin/users
// @access  Private (ADMIN)
const adminListUsers = async (req, res) => {
  try {
    const allUsers = await MongoDb.users.find({});
    const safeUsers = allUsers.map((u) => ({
      id: String(u._id || u.id),
      name: u.name,
      email: u.email,
      role: u.role,
      status: u.accountStatus === 'SUSPENDED' ? 'Suspended' : 'Active',
      accountStatus: u.accountStatus || 'ACTIVE',
      createdAt: u.createdAt
    }));

    return res.status(200).json({
      success: true,
      count: safeUsers.length,
      users: safeUsers
    });
  } catch (error) {
    console.error('[Admin List Users Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to list platform users' });
  }
};

// @desc    Admin: Toggle or update user account status (Active / Suspended)
// @route   PATCH /api/admin/users/:id/status
// @access  Private (ADMIN)
const adminUpdateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const targetStatus = String(status || '').toUpperCase();

    if (!['ACTIVE', 'SUSPENDED', 'ACTIVE_VERIFIED', 'VERIFIED'].includes(targetStatus)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status. Allowed values: ACTIVE, SUSPENDED'
      });
    }

    const targetUser = await MongoDb.users.findById(id);
    if (!targetUser) {
      return res.status(404).json({ success: false, error: 'User account not found' });
    }

    if (targetUser.role === 'ADMIN' && String(targetUser._id || targetUser.id) === String(req.user._id || req.user.id)) {
      return res.status(403).json({ success: false, error: 'Admin cannot suspend their own account' });
    }

    const newAccountStatus = targetStatus === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE';
    targetUser.accountStatus = newAccountStatus;
    await targetUser.save();

    await recordAuditLog({
      actorId: req.user._id || req.user.id,
      actorRole: req.user.role,
      action: 'ADMIN_USER_STATUS_UPDATED',
      targetType: 'User',
      targetId: String(targetUser._id || targetUser.id),
      details: { accountStatus: newAccountStatus },
      req
    });

    return res.status(200).json({
      success: true,
      message: `User account status updated to ${newAccountStatus}`,
      user: {
        id: String(targetUser._id || targetUser.id),
        name: targetUser.name,
        email: targetUser.email,
        role: targetUser.role,
        status: newAccountStatus === 'SUSPENDED' ? 'Suspended' : 'Active',
        accountStatus: newAccountStatus
      }
    });
  } catch (error) {
    console.error('[Admin Update User Status Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to update user account status' });
  }
};

// @desc    Admin: Get system statistics and activity audit logs
// @route   GET /api/admin/metrics
// @access  Private (ADMIN)
const adminGetMetrics = async (req, res) => {
  try {
    const [allUsers, allAppts, logs] = await Promise.all([
      MongoDb.users.find({}),
      MongoDb.appointments.find({}),
      MongoDb.auditLogs.find({}).then(res => (Array.isArray(res) ? res.slice(0, 30) : []))
    ]);

    const stats = {
      totalUsers: allUsers.length,
      patients: allUsers.filter(u => u.role === 'PATIENT').length,
      doctors: allUsers.filter(u => u.role === 'DOCTOR').length,
      approvedDoctors: allUsers.filter(u => u.role === 'DOCTOR' && isDoctorApproved(u)).length,
      pendingDoctors: allUsers.filter(u => u.role === 'DOCTOR' && u.doctorVerification?.status === 'PENDING').length,
      appointments: {
        total: allAppts.length,
        pending: allAppts.filter(a => a.status === 'Pending').length,
        confirmed: allAppts.filter(a => a.status === 'Confirmed').length,
        completed: allAppts.filter(a => a.status === 'Completed').length,
        rejected: allAppts.filter(a => a.status === 'Rejected').length,
        cancelled: allAppts.filter(a => a.status === 'Cancelled').length
      }
    };

    return res.status(200).json({
      success: true,
      stats,
      auditLogs: logs
    });
  } catch (error) {
    console.error('[Admin Get Metrics Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to fetch admin metrics' });
  }
};

module.exports = {
  isDoctorApproved,
  formatPublicDoctor,
  mergeDoctorUserAndProfile,
  loadAllMergedDoctors,
  resolveDoctorRecord,
  computeSlotsForDate,
  listApprovedDoctors,
  getNearbyDoctors,
  getApprovedDoctorById,
  getDoctorSlotsForDate,
  getOwnDoctorProfile,
  updateOwnDoctorProfile,
  updateOwnDoctorAvailability,
  getOwnDoctorSchedule,
  getDoctorDashboard,
  getSharedRecordsForPatient,
  adminListDoctors,
  adminVerifyDoctor,
  adminListUsers,
  adminUpdateUserStatus,
  adminGetMetrics
};
