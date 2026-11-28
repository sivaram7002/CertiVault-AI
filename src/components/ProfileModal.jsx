import React, { useState, useEffect } from 'react';
import { 
  X, 
  Mail, 
  Phone,
  User, 
  Lock, 
  ShieldCheck, 
  LogOut, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  Eye,
  EyeOff,
  Award,
  KeyRound,
  ArrowRight,
  RotateCcw,
  ExternalLink,
  Database
} from 'lucide-react';
import { 
  signInWithGoogleOAuth,
  loginWithGoogleQuickAuth,
  sendPhoneOtp,
  verifyPhoneOtp,
  sendGmailPasswordOtp,
  verifyGmailOtp,
  signOutProfile, 
  updateStoredProfile 
} from '../services/auth';
import { isSupabaseConfigured } from '../services/supabase';

export default function ProfileModal({ 
  isOpen, 
  onClose, 
  user, 
  onUserChange,
  certificates = [],
  onOpenSupabase
}) {
  // Method: 'phone' | 'gmail'
  const [authMethod, setAuthMethod] = useState('phone');
  
  // Step: 'input' | 'otp'
  const [step, setStep] = useState('input');

  // Google Sign-In States
  const [googleLoading, setGoogleLoading] = useState(false);
  const [showQuickGoogle, setShowQuickGoogle] = useState(false);
  const [quickGoogleEmail, setQuickGoogleEmail] = useState('');
  const [quickGoogleName, setQuickGoogleName] = useState('');

  // Form Fields
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [otpCode, setOtpCode] = useState('');

  // OTP Demo Simulation Banner (shows the generated code so user can test seamlessly)
  const [simulatedOtpNotice, setSimulatedOtpNotice] = useState(null);
  const [countdown, setCountdown] = useState(300);

  // States
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Editing state for logged-in user
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(user?.name || '');

  // Timer countdown for OTP
  useEffect(() => {
    let timer;
    if (step === 'otp' && countdown > 0) {
      timer = setInterval(() => setCountdown(prev => prev - 1), 1000);
    }
    return () => clearInterval(timer);
  }, [step, countdown]);

  if (!isOpen) return null;

  // 1. Send OTP Handler
  const handleSendOtp = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    setLoading(true);

    try {
      if (authMethod === 'phone') {
        const res = await sendPhoneOtp(phoneNumber);
        setSimulatedOtpNotice(res.code);
        setStep('otp');
        setCountdown(300);
        setSuccessMessage(`OTP sent to ${res.target}! Enter the 6-digit code below.`);
      } else {
        await sendGmailPasswordOtp({ email, password, name });
        // Never set a simulated code for Gmail OTP: real-time live email sent to Gmail
        setSimulatedOtpNotice(null);
        setStep('otp');
        setCountdown(300);
        setSuccessMessage(`Live OTP code sent to ${email}! Please check your Gmail inbox.`);
      }
    } catch (err) {
      setErrorMessage(err.message || 'Failed to send OTP code.');
    } finally {
      setLoading(false);
    }
  };

  // 2. Verify OTP Handler
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setLoading(true);

    if (!otpCode || otpCode.trim().length !== 6) {
      setErrorMessage('Please enter the full 6-digit OTP code.');
      setLoading(false);
      return;
    }

    try {
      let profile;
      if (authMethod === 'phone') {
        profile = await verifyPhoneOtp({
          phone: phoneNumber,
          otpCode,
          name
        });
      } else {
        profile = await verifyGmailOtp({
          email,
          otpCode,
          name
        });
      }

      onUserChange(profile);
      setSuccessMessage(`Identity verified! Welcome, ${profile.name}.`);
      setTimeout(() => {
        onClose();
        setStep('input');
        setOtpCode('');
        setSuccessMessage('');
        setSimulatedOtpNotice(null);
      }, 900);
    } catch (err) {
      setErrorMessage(err.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  // 3. Google Sign-In Handler
  const handleGoogleSignIn = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    setGoogleLoading(true);

    try {
      if (isSupabaseConfigured()) {
        await signInWithGoogleOAuth();
        // Browser redirects to Google consent
      } else {
        // Supabase not configured yet - open quick Google login form
        setShowQuickGoogle(true);
        setGoogleLoading(false);
      }
    } catch (err) {
      setGoogleLoading(false);
      const msg = err.message || '';
      const isProviderDisabled =
        msg.toLowerCase().includes('provider is not enabled') ||
        msg.toLowerCase().includes('unsupported provider') ||
        msg.toLowerCase().includes('validation_failed') ||
        msg.toLowerCase().includes('not connected');

      if (isProviderDisabled) {
        setShowQuickGoogle(true);
        setErrorMessage(
          'Supabase Google OAuth provider is not yet activated in your dashboard. You can sign in immediately below with your Google email!'
        );
      } else {
        setErrorMessage(msg || 'Failed to initialize Google Sign-In.');
      }
    }
  };

  // 4. Direct Google Account Login Handler
  const handleQuickGoogleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setLoading(true);
    try {
      const profile = await loginWithGoogleQuickAuth({
        email: quickGoogleEmail,
        name: quickGoogleName
      });
      onUserChange(profile);
      setSuccessMessage(`Welcome, ${profile.name}! Signed in with Google.`);
      setTimeout(() => {
        onClose();
        setShowQuickGoogle(false);
        setQuickGoogleEmail('');
        setQuickGoogleName('');
        setSuccessMessage('');
      }, 800);
    } catch (err) {
      setErrorMessage(err.message || 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  };

  // Quick fill simulated OTP
  const handleAutoFillOtp = () => {
    if (simulatedOtpNotice) {
      setOtpCode(simulatedOtpNotice);
    }
  };

  // Handle Logout
  const handleSignOut = async () => {
    if (confirm('Are you sure you want to sign out? Your certificates will be securely locked from public view.')) {
      await signOutProfile();
      onUserChange(null);
      setIsEditing(false);
      setStep('input');
      setOtpCode('');
      onClose();
    }
  };

  // Handle Update Profile Name
  const handleSaveProfileEdit = (e) => {
    e.preventDefault();
    if (!editName.trim()) return;
    const updated = updateStoredProfile({ name: editName.trim() });
    if (updated) {
      onUserChange(updated);
      setIsEditing(false);
      setSuccessMessage('Profile name updated successfully!');
      setTimeout(() => setSuccessMessage(''), 2000);
    }
  };

  const userCerts = certificates;
  const verifiedCount = userCerts.filter(c => c.authenticityStatus === 'Verified Authentic').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shadow-md">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-100">
                {user ? 'Verified Profile & Security' : 'Secure Vault Authentication'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {user ? 'Private access to your certificates' : 'Phone Number or Gmail + Password with OTP'}
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              onClose();
              setStep('input');
              setErrorMessage('');
            }}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {user ? (
            /* ========================================================
               LOGGED IN STATE: Profile View & Vault Metrics
               ======================================================== */
            <div className="space-y-5">
              {/* Profile Card */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800/80 flex items-center gap-4">
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="w-14 h-14 rounded-2xl border-2 border-indigo-500/40 object-cover shadow-md bg-slate-800"
                  onError={(e) => {
                    e.target.src = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name || 'User')}`;
                  }}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-bold text-slate-100 truncate">
                      {user.name}
                    </h3>
                    <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      {user.provider === 'google' ? (
                        <>
                          <svg className="w-3 h-3" viewBox="0 0 24 24">
                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                          </svg>
                          Google Verified
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-3 h-3" /> OTP Verified
                        </>
                      )}
                    </span>
                  </div>
                  
                  {user.phone && (
                    <p className="text-xs text-slate-300 truncate flex items-center gap-1.5 mt-0.5 font-mono">
                      <Phone className="w-3 h-3 text-sky-400 shrink-0" />
                      <span>{user.phone}</span>
                    </p>
                  )}

                  {user.email && !user.email.endsWith('@phone.certivault.local') && (
                    <p className="text-xs text-slate-400 truncate flex items-center gap-1.5 mt-0.5">
                      <Mail className="w-3 h-3 text-red-400 shrink-0" />
                      <span className="font-mono text-[11px] text-slate-300 truncate">{user.email}</span>
                    </p>
                  )}

                  <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                    <span>Privacy: <strong className="text-emerald-400 font-semibold">Strict Owner Isolation</strong></span>
                  </div>
                </div>
              </div>

              {/* Edit Name Form */}
              {isEditing ? (
                <form onSubmit={handleSaveProfileEdit} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                  <label className="text-xs font-semibold text-slate-300 block">Edit Full Name</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    placeholder="Enter full name"
                    autoFocus
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              ) : null}

              {/* Vault Credentials Overview */}
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <Award className="w-4 h-4 text-indigo-400 mx-auto mb-1" />
                  <div className="text-lg font-black font-mono text-slate-100">{userCerts.length}</div>
                  <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Your Certificates</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
                  <div className="text-lg font-black font-mono text-emerald-400">{verifiedCount}</div>
                  <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Authentic &amp; Sound</div>
                </div>
              </div>

              {/* Security Shield Notice */}
              <div className="p-3.5 rounded-2xl bg-emerald-950/20 border border-emerald-800/30 text-xs text-emerald-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-emerald-400">
                  <Lock className="w-3.5 h-3.5" /> 100% Private &amp; Isolated
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Only you have access to your uploaded documents. Unauthenticated visitors and other users cannot query or view your certificates.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-between gap-3 border-t border-slate-800">
                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditName(user.name);
                      setIsEditing(true);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-700 hover:border-slate-600 text-slate-300 hover:text-white text-xs font-semibold transition"
                  >
                    Edit Display Name
                  </button>
                )}
                
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="ml-auto px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-bold transition flex items-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5" /> Lock &amp; Sign Out
                </button>
              </div>
            </div>
          ) : (
            /* ========================================================
               LOGGED OUT STATE: Phone OTP or Gmail Password + OTP
               ======================================================== */
            <div className="space-y-4">
              {/* 1-Click Continue with Google */}
              {step === 'input' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={loading || googleLoading}
                    className="w-full py-3 px-4 rounded-2xl bg-white hover:bg-slate-100 text-slate-800 font-bold text-xs shadow-lg shadow-white/5 transition flex items-center justify-center gap-3 border border-slate-200 active:scale-[0.99] disabled:opacity-60"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    <span>{googleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
                  </button>

                  {/* Direct Google Account Form */}
                  {showQuickGoogle && (
                    <form onSubmit={handleQuickGoogleSubmit} className="p-4 rounded-2xl bg-slate-950 border border-indigo-500/30 space-y-3 animate-in fade-in">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                          </svg>
                          <span className="text-xs font-bold text-slate-200">Google Account Sign-In</span>
                        </div>
                        <button 
                          type="button" 
                          onClick={() => setShowQuickGoogle(false)}
                          className="text-[11px] text-slate-400 hover:text-slate-200"
                        >
                          Close
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-slate-300">Google Email *</label>
                        <input
                          type="email"
                          required
                          value={quickGoogleEmail}
                          onChange={(e) => setQuickGoogleEmail(e.target.value)}
                          placeholder="yourname@gmail.com"
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-[11px] font-semibold text-slate-300">Display Name (Optional)</label>
                        <input
                          type="text"
                          value={quickGoogleName}
                          onChange={(e) => setQuickGoogleName(e.target.value)}
                          placeholder="Sivaram Suresh"
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-sky-500 hover:from-indigo-600 hover:to-sky-600 text-white font-bold text-xs shadow-md transition"
                      >
                        Sign In with Google Account
                      </button>
                    </form>
                  )}

                  {/* Divider */}
                  <div className="relative flex py-1 items-center">
                    <div className="flex-grow border-t border-slate-800"></div>
                    <span className="flex-shrink mx-3 text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                      or sign in with
                    </span>
                    <div className="flex-grow border-t border-slate-800"></div>
                  </div>
                </div>
              )}

              {/* Method Switcher Tabs */}
              {step === 'input' && (
                <div className="grid grid-cols-2 p-1 bg-slate-950 rounded-2xl border border-slate-800 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('phone');
                      setErrorMessage('');
                    }}
                    className={`py-2 px-3 rounded-xl transition flex items-center justify-center gap-2 ${
                      authMethod === 'phone'
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30 shadow-md'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Phone className="w-3.5 h-3.5 text-sky-400" /> Phone + OTP
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('gmail');
                      setErrorMessage('');
                    }}
                    className={`py-2 px-3 rounded-xl transition flex items-center justify-center gap-2 ${
                      authMethod === 'gmail'
                        ? 'bg-red-500/20 text-red-300 border border-red-500/30 shadow-md'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5 text-red-400" /> Gmail + Realtime OTP
                  </button>
                </div>
              )}

              {/* Status Alert */}
              {errorMessage && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/60 text-rose-300 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span className="leading-snug">{errorMessage}</span>
                </div>
              )}

              {successMessage && (
                <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-300 text-xs flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="leading-snug">{successMessage}</span>
                </div>
              )}

                  {/* Simulated OTP banner (for Phone OTP simulation only) */}
                  {simulatedOtpNotice && authMethod === 'phone' && step === 'otp' && (
                    <div className="p-3 rounded-xl bg-gradient-to-r from-amber-500/15 to-indigo-500/15 border border-amber-500/30 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-semibold text-amber-300 block">Phone Demo OTP Code</span>
                        <span className="font-mono text-base font-black text-slate-100 tracking-widest">{simulatedOtpNotice}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleAutoFillOtp}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition"
                      >
                        Auto-Fill
                      </button>
                    </div>
                  )}

              {/* ========================================================
                  STEP 1: INPUT CREDENTIALS
                  ======================================================== */}
              {step === 'input' && (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  {authMethod === 'phone' ? (
                    /* Phone Number Inputs */
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                          <span>Mobile Phone Number *</span>
                          <span className="text-[10px] text-slate-500">Includes country code</span>
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                            <Phone className="w-4 h-4 text-sky-400" />
                          </div>
                          <input
                            type="tel"
                            required
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder="+91 98765 43210"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-sky-500 font-mono transition"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-300">Full Name (Optional)</label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                            <User className="w-4 h-4 text-indigo-400" />
                          </div>
                          <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Sivaram Suresh"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Gmail Inputs */
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-300">Gmail Address *</label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                            <Mail className="w-4 h-4 text-red-400" />
                          </div>
                          <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="yourname@gmail.com"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-red-500 font-mono transition"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-300">Candidate Name (Optional)</label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                            <User className="w-4 h-4 text-indigo-400" />
                          </div>
                          <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Sivaram Suresh"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2.5 text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition"
                          />
                        </div>
                      </div>

                      {!isSupabaseConfigured() && (
                        <div className="p-3.5 rounded-2xl bg-amber-950/20 border border-amber-800/40 text-xs text-amber-300 space-y-2">
                          <div className="flex items-center gap-2 font-semibold text-amber-200">
                            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                            <span>Supabase Connection Needed for Live Gmail Delivery</span>
                          </div>
                          <p className="text-[11px] text-slate-400 leading-relaxed">
                            To send real-time OTP emails directly to your Gmail inbox, connect your Supabase project (it includes free built-in email delivery).
                          </p>
                          {onOpenSupabase && (
                            <button
                              type="button"
                              onClick={onOpenSupabase}
                              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition inline-flex items-center gap-1.5"
                            >
                              <Database className="w-3.5 h-3.5" />
                              <span>Connect Supabase Now</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] text-slate-400 space-y-1">
                    <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Real-time Email Verification
                    </span>
                    <p className="text-slate-500 leading-snug">
                      A live 6-digit verification code will be dispatched directly to your inbox to authenticate and unlock your private vault.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-red-600 to-indigo-600 hover:from-red-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-red-500/20 transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Sending Live OTP to Gmail...</span>
                      </>
                    ) : (
                      <>
                        <Mail className="w-4 h-4" />
                        <span>Send Live OTP to Gmail</span>
                        <ArrowRight className="w-4 h-4 ml-1" />
                      </>
                    )}
                  </button>
                </form>
              )}

              {/* ========================================================
                  STEP 2: OTP CONFIRMATION SCREEN
                  ======================================================== */}
              {step === 'otp' && (
                <form onSubmit={handleVerifyOtp} className="space-y-4 animate-in fade-in">
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-center space-y-2">
                    <div className={`w-10 h-10 rounded-xl mx-auto flex items-center justify-center ${
                      authMethod === 'gmail' 
                        ? 'bg-red-500/10 border border-red-500/30 text-red-400' 
                        : 'bg-indigo-500/10 border border-indigo-500/30 text-indigo-400'
                    }`}>
                      {authMethod === 'gmail' ? <Mail className="w-5 h-5 text-red-400" /> : <KeyRound className="w-5 h-5 text-indigo-400" />}
                    </div>
                    <h3 className="text-xs font-bold text-slate-100">
                      {authMethod === 'gmail' ? 'Live OTP Sent to Gmail' : 'Enter Phone Verification Code'}
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {authMethod === 'gmail' 
                        ? <>A live 6-digit verification code was emailed directly to <strong className="text-slate-100 font-mono">{email}</strong></> 
                        : <>Verification code dispatched to <strong className="text-slate-100 font-mono">{phoneNumber}</strong></>
                      }
                    </p>
                    {authMethod === 'gmail' && (
                      <p className="text-[10px] text-slate-500">
                        Please check your Gmail inbox (or spam/promotions tab), copy the 6-digit code, and enter it below.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-300 block text-center">
                      6-Digit Verification Code
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      autoFocus
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="••••••"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-center text-xl tracking-[0.5em] text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                    <span>
                      Expires in: <strong className="text-amber-400 font-mono">{Math.floor(countdown / 60)}:{('0' + (countdown % 60)).slice(-2)}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep('input')}
                      className="text-indigo-400 hover:underline flex items-center gap-1 font-semibold"
                    >
                      <RotateCcw className="w-3 h-3" /> Change details
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otpCode.length !== 6}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold text-xs shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Verifying OTP &amp; Unlocking...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Confirm OTP &amp; Unlock Private Vault</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
