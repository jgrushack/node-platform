"use client";

import {
  useState,
  useRef,
  useEffect,
  useTransition,
  useCallback,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import {
  Sparkles,
  CheckCircle,
  Video,
  Camera,
  Circle,
  Square,
  RotateCcw,
  Loader2,
  AlertCircle,
} from "lucide-react";
import {
  createDraftApplication,
  finalizeApplication,
  prepareVideoUpload,
  linkApplicationVideo,
} from "@/lib/actions/applications";
import { SEASON_TITLE } from "@/lib/season";

type VideoUploadStatus =
  | "idle"
  | "preparing"
  | "uploading"
  | "done"
  | "failed";

type VideoUploadState = {
  status: VideoUploadStatus;
  bytesUploaded: number;
  bytesTotal: number;
  bytesPerSecond: number;
  error: string | null;
};

const INITIAL_UPLOAD_STATE: VideoUploadState = {
  status: "idle",
  bytesUploaded: 0,
  bytesTotal: 0,
  bytesPerSecond: 0,
  error: null,
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.ceil(seconds % 60);
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

const steps = [
  { label: "Welcome" },
  { label: "Personal" },
  { label: "Experience" },
  { label: "Contribution" },
  { label: "Video" },
  { label: "Review" },
  { label: "Confirm" },
];

const VIDEO_STEP = 4;
const DRAFT_KEY = "node-apply-draft-v1";

// Every burn an applicant could have attended, newest first. The burn wraps
// in early September, so the current year only counts from September on.
// 2020 and 2021 had no event.
function getBurnYears(): string[] {
  const now = new Date();
  const latest = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  const years: string[] = [];
  for (let y = latest; y >= 1990; y--) {
    if (y !== 2020 && y !== 2021) years.push(String(y));
  }
  return years;
}

const BURN_YEARS = getBurnYears();
const RECENT_YEAR_COUNT = 8;

const TEN_PRINCIPLES: { name: string; description: string }[] = [
  { name: "Radical Inclusion", description: "Anyone may be a part of Burning Man. We welcome and respect the stranger. No prerequisites exist for participation in our community." },
  { name: "Gifting", description: "Burning Man is devoted to acts of gift giving. The value of a gift is unconditional. Gifting does not contemplate a return or an exchange for something of equal value." },
  { name: "Decommodification", description: "In order to preserve the spirit of gifting, our community seeks to create social environments that are unmediated by commercial sponsorships, transactions, or advertising." },
  { name: "Radical Self-reliance", description: "Burning Man encourages the individual to discover, exercise and rely on their inner resources." },
  { name: "Radical Self-expression", description: "Radical self-expression arises from the unique gifts of the individual. No one other than the individual or a collaborating group can determine its content." },
  { name: "Communal Effort", description: "Our community values creative cooperation and collaboration. We strive to produce, promote and protect social networks, public spaces, works of art, and methods of communication that support such interaction." },
  { name: "Civic Responsibility", description: "We value civil society. Community members who organize events should assume responsibility for public welfare and endeavor to communicate civic responsibilities to participants." },
  { name: "Leaving No Trace", description: "Our community respects the environment. We are committed to leaving no physical trace of our activities wherever we gather." },
  { name: "Participation", description: "Our community is committed to a radically participatory ethic. We believe that transformative change, whether in the individual or in society, can occur only through the medium of deeply personal participation." },
  { name: "Immediacy", description: "Immediate experience is, in many ways, the most important touchstone of value in our culture. We seek to overcome barriers that stand between us and a recognition of our inner selves." },
];

interface ApplyFormData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  playaName: string;
  beenToBm: boolean | null;
  yearsAttended: string[];
  previousCamps: string;
  virginExpectations: string;
  favoritePrinciple: string;
  principleReason: string;
  skills: string;
  referredBy: string;
  videoFile: File | null;
  agreeTerms: boolean;
}

type FieldErrors = Partial<Record<keyof ApplyFormData, string>>;

type FormStepProps = {
  form: ApplyFormData;
  update: <K extends keyof ApplyFormData>(field: K, value: ApplyFormData[K]) => void;
  errors: FieldErrors;
};

const EMPTY_FORM: ApplyFormData = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  playaName: "",
  beenToBm: null,
  yearsAttended: [],
  previousCamps: "",
  virginExpectations: "",
  favoritePrinciple: "",
  principleReason: "",
  skills: "",
  referredBy: "",
  videoFile: null,
  agreeTerms: false,
};

function FieldError({ field, errors }: { field: keyof ApplyFormData; errors: FieldErrors }) {
  const message = errors[field];
  if (!message) return null;
  return (
    <p id={`apply-${field}-error`} role="alert" className="text-sm font-medium text-coral">
      {message}
    </p>
  );
}

// aria wiring shared by every validated control.
function fieldAria(field: keyof ApplyFormData, errors: FieldErrors) {
  return errors[field]
    ? { "aria-invalid": true as const, "aria-describedby": `apply-${field}-error` }
    : {};
}

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 200 : -200,
    opacity: 0,
  }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({
    x: direction > 0 ? -200 : 200,
    opacity: 0,
  }),
};

// Returns the problems on a step, keyed by field, in the order they appear
// on screen so the first one can take focus.
function validateStep(step: number, form: ApplyFormData): FieldErrors {
  const errors: FieldErrors = {};
  if (step === 1) {
    if (!form.firstName.trim()) errors.firstName = "Add your first name.";
    if (!form.lastName.trim()) errors.lastName = "Add your last name.";
    if (!form.email.trim()) {
      errors.email = "Add your email so we can reply.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errors.email = "That email doesn't look right. Check for typos.";
    }
  }
  if (step === 2) {
    if (form.beenToBm === null) {
      errors.beenToBm = "Pick yes or no.";
    } else if (form.beenToBm) {
      if (form.yearsAttended.length === 0) {
        errors.yearsAttended = "Pick at least one year you went.";
      }
      if (!form.previousCamps.trim()) {
        errors.previousCamps =
          "Tell us who you camped with, even if it was open camping.";
      }
    } else {
      if (!form.favoritePrinciple) {
        errors.favoritePrinciple = "Pick the principle that speaks to you most.";
      } else if (!form.principleReason.trim()) {
        errors.principleReason = "Add a sentence or two on why.";
      }
    }
  }
  if (step === 3) {
    if (!form.skills.trim()) errors.skills = "Tell us what you'd bring to camp.";
    if (!form.referredBy.trim()) {
      errors.referredBy = "Name the NODE camper who sent you our way.";
    }
  }
  if (step === VIDEO_STEP && !form.videoFile) {
    errors.videoFile = "Record or upload your video to continue.";
  }
  return errors;
}

export default function ApplyClient() {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(0);
  const [form, setForm] = useState<ApplyFormData>(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  // "restored" = answers came back from a previous visit; "ready" = safe to
  // start writing the draft; "loading" = haven't checked storage yet.
  const [draftState, setDraftState] = useState<"loading" | "ready" | "restored">(
    "loading"
  );

  const [isPending, startTransition] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [applicationId, setApplicationId] = useState<string | null>(null);
  const [uploadState, setUploadState] = useState<VideoUploadState>(
    INITIAL_UPLOAD_STATE
  );

  // Holds the active upload XHR so we can abort / retry it.
  const uploadXhrRef = useRef<XMLHttpRequest | null>(null);
  const uploadStartRef = useRef<number>(0);
  const lastUploadedFileRef = useRef<File | null>(null);

  function buildApplicationPayload() {
    return {
      firstName: form.firstName,
      lastName: form.lastName,
      email: form.email,
      phone: form.phone,
      playaName: form.playaName,
      yearsAttended: form.beenToBm
        ? form.yearsAttended.slice().sort().join(", ")
        : "Virgin Burner",
      previousCamps: form.previousCamps,
      favoritePrinciple: form.favoritePrinciple,
      principleReason: form.principleReason,
      skills: form.skills,
      referredBy: form.referredBy,
    };
  }

  const startVideoUpload = useCallback(
    async (file: File, id: string) => {
      setUploadState({
        ...INITIAL_UPLOAD_STATE,
        status: "preparing",
        bytesTotal: file.size,
      });

      const prep = await prepareVideoUpload(
        id,
        file.name,
        file.size,
        file.type
      );
      if ("error" in prep) {
        console.error("[tus prep]", prep.error);
        setUploadState((s) => ({
          ...s,
          status: "failed",
          error: prep.error,
        }));
        return;
      }

      if (!prep.signedUploadUrl || !prep.token) {
        console.error("[upload] missing signed url or token");
        setUploadState((s) => ({
          ...s,
          status: "failed",
          error: "We couldn't open an upload slot.",
        }));
        return;
      }

      // Single-shot PUT against a Supabase signed-upload URL. tus is not used
      // here: anon-key tus is blocked by missing DML on storage.s3_multipart_*
      // and the signed-upload endpoint is not a tus endpoint. The signed token
      // bypasses RLS for this exact object path, scoped + short-lived.
      uploadXhrRef.current?.abort();
      uploadStartRef.current = Date.now();
      const pathForLink = prep.path;

      const xhr = new XMLHttpRequest();
      xhr.open("PUT", prep.signedUploadUrl, true);
      xhr.setRequestHeader("Authorization", `Bearer ${prep.token}`);
      xhr.setRequestHeader(
        "Content-Type",
        file.type || "application/octet-stream"
      );
      xhr.setRequestHeader("x-upsert", "true");

      xhr.upload.onprogress = (e: ProgressEvent) => {
        if (!e.lengthComputable) return;
        const elapsedSec = (Date.now() - uploadStartRef.current) / 1000;
        const speed = elapsedSec > 0 ? e.loaded / elapsedSec : 0;
        setUploadState({
          status: "uploading",
          bytesUploaded: e.loaded,
          bytesTotal: e.total,
          bytesPerSecond: speed,
          error: null,
        });
      };

      xhr.onload = async () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          const linkResult = await linkApplicationVideo(id, pathForLink);
          if ("error" in linkResult) {
            console.error("[upload link]", linkResult.error);
            setUploadState((s) => ({
              ...s,
              status: "failed",
              error: linkResult.error,
            }));
            return;
          }
          setUploadState((s) => ({
            ...s,
            status: "done",
            bytesUploaded: s.bytesTotal,
            bytesPerSecond: 0,
            error: null,
          }));
        } else {
          console.error("[upload]", xhr.status, xhr.responseText);
          setUploadState((s) => ({
            ...s,
            status: "failed",
            error:
              xhr.status === 413
                ? "The file is too large for our storage. Try a shorter or lower-quality video."
                : `Storage turned the upload away (code ${xhr.status}).`,
          }));
        }
      };

      xhr.onerror = () => {
        console.error("[upload] network error");
        setUploadState((s) => ({
          ...s,
          status: "failed",
          error: "The connection dropped partway through.",
        }));
      };

      uploadXhrRef.current = xhr;
      lastUploadedFileRef.current = file;
      xhr.send(file);
    },
    []
  );

  function retryUpload() {
    const file = form.videoFile ?? lastUploadedFileRef.current;
    if (!file || !applicationId) return;
    void startVideoUpload(file, applicationId);
  }

  // Clean up any in-flight upload on unmount.
  useEffect(() => {
    return () => {
      uploadXhrRef.current?.abort();
    };
  }, []);

  // Bring back answers from an earlier visit. The video can't be stored, so
  // a restored draft never resumes past the video step.
  useEffect(() => {
    let restored = false;
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as {
          form?: Partial<ApplyFormData>;
          step?: number;
        };
        if (saved.form && typeof saved.step === "number" && saved.step > 0) {
          const savedForm = saved.form;
          const savedStep = saved.step;
          restored = true;
          queueMicrotask(() => {
            setForm({ ...EMPTY_FORM, ...savedForm, videoFile: null });
            setStep(Math.min(Math.max(savedStep, 0), VIDEO_STEP));
            setDraftState("restored");
          });
        }
      }
    } catch {
      // Private mode or corrupt draft: start clean.
    }
    if (!restored) queueMicrotask(() => setDraftState("ready"));
  }, []);

  // Save answers as they're typed, until the application is submitted.
  useEffect(() => {
    if (draftState === "loading" || step >= steps.length - 1) return;
    try {
      const { videoFile: _videoFile, ...rest } = form;
      void _videoFile;
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ form: rest, step }));
    } catch {
      // Storage unavailable: the form still works, it just won't survive a refresh.
    }
  }, [form, step, draftState]);

  // Warn before leaving while the video is still on its way up.
  const uploadInFlight =
    uploadState.status === "preparing" || uploadState.status === "uploading";
  useEffect(() => {
    if (!uploadInFlight) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploadInFlight]);

  // Move focus to each new step so keyboard and screen-reader users land on
  // it. Stable identity: this must only run when the step element mounts.
  const hasNavigatedRef = useRef(false);
  const focusStep = useCallback((el: HTMLDivElement | null) => {
    if (el && hasNavigatedRef.current) el.focus({ preventScroll: true });
  }, []);

  function goTo(nextStep: number, dir: number) {
    hasNavigatedRef.current = true;
    setErrors({});
    setDirection(dir);
    setStep(nextStep);
    window.scrollTo({ top: 0 });
  }

  function next() {
    const problems = validateStep(step, form);
    const firstField = Object.keys(problems)[0];
    if (firstField) {
      setErrors(problems);
      document.getElementById(`apply-${firstField}`)?.focus();
      return;
    }
    goTo(Math.min(step + 1, steps.length - 1), 1);
  }

  function prev() {
    goTo(Math.max(step - 1, 0), -1);
  }

  function update<K extends keyof ApplyFormData>(field: K, value: ApplyFormData[K]) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => {
      if (!e[field]) return e;
      const rest = { ...e };
      delete rest[field];
      return rest;
    });
  }

  function startOver() {
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      // Nothing to clear.
    }
    setForm(EMPTY_FORM);
    setDraftState("ready");
    goTo(0, -1);
  }

  function handleSubmit() {
    setSubmitError(null);
    startTransition(async () => {
      const payload = buildApplicationPayload();

      // Save the application first — this is the critical path. If anything
      // after this point fails (video upload, network, browser close), the
      // committee still has the application and can reach out.
      let id = applicationId;
      if (!id) {
        const draft = await createDraftApplication(payload);
        if ("error" in draft) {
          setSubmitError(draft.error);
          return;
        }
        id = draft.id;
        setApplicationId(id);
      }

      const finalized = await finalizeApplication(id, payload);
      if ("error" in finalized) {
        setSubmitError(finalized.error);
        return;
      }

      // The row is saved, so the local draft has done its job.
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        // Nothing to clear.
      }

      // Advance to confirmation immediately — the row is saved.
      goTo(steps.length - 1, 1);

      // Kick off the chunked, resumable video upload from the confirmation
      // screen. Progress + retry surface there; the user can try again
      // without losing their application if the upload fails.
      if (form.videoFile) {
        void startVideoUpload(form.videoFile, id);
      }
    });
  }

  const progress = ((step + 1) / steps.length) * 100;

  return (
    <main className="min-h-screen px-4 py-20 sm:px-6 sm:py-24">
      <div className="mx-auto max-w-xl">
        {/* Progress */}
        <div className="mb-8 glass-card rounded-2xl p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="text-sand-400">
              Step {step + 1} of {steps.length}
            </span>
            <span className="text-pink-400">{steps[step].label}</span>
          </div>
          <Progress
            value={progress}
            aria-label={`Application progress: step ${step + 1} of ${steps.length}, ${steps[step].label}`}
            className="h-2 bg-blue-900/50"
          />
        </div>

        {draftState === "restored" && step < steps.length - 1 && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-sand-400/15 bg-sand-400/5 px-4 py-3 text-sm text-sand-200">
            <p>
              Welcome back. Your answers are still here; only your video needs
              adding again.
            </p>
            <button
              type="button"
              onClick={startOver}
              className="font-medium text-pink-400 underline underline-offset-4 hover:text-pink-300"
            >
              Start over
            </button>
          </div>
        )}

        {/* Step content */}
        <div className="glass-card relative min-h-[400px] overflow-hidden rounded-2xl p-4 sm:p-8">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={step}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3, ease: "easeInOut" }}
              ref={focusStep}
              tabIndex={-1}
              className="outline-none"
            >
              {step === 0 && <WelcomeStep />}
              {step === 1 && <PersonalStep form={form} update={update} errors={errors} />}
              {step === 2 && <ExperienceStep form={form} update={update} errors={errors} />}
              {step === 3 && <ContributionStep form={form} update={update} errors={errors} />}
              {step === 4 && <VideoStep form={form} update={update} errors={errors} />}
              {step === 5 && <ReviewStep form={form} />}
              {step === 6 && (
                <ConfirmStep
                  uploadState={uploadState}
                  hasVideo={!!form.videoFile}
                  onRetry={retryUpload}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Error message */}
        {submitError && (
          <div role="alert" className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
            {submitError}
          </div>
        )}

        {/* Navigation */}
        <div className="mt-6 flex justify-between">
          <Button
            variant="ghost"
            onClick={prev}
            disabled={step === 0 || step === steps.length - 1 || isPending}
            className="text-sand-300 hover:text-sand-100 justify-center"
          >
            Back
          </Button>
          {step < steps.length - 1 && (
            <Button
              onClick={step === steps.length - 2 ? handleSubmit : next}
              disabled={isPending}
              className="rounded-full bg-pink-600 text-white hover:bg-pink-700 glow-pink justify-center"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Submitting…
                </>
              ) : step === steps.length - 2 ? (
                "Submit"
              ) : (
                "Continue"
              )}
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}

function WelcomeStep() {
  return (
    <div className="flex flex-col items-center text-center">
      <Sparkles className="mb-4 h-12 w-12 text-pink-400" />
      <h2 className="text-3xl font-bold text-gradient-warm">
        Apply to <span className="font-brand">{SEASON_TITLE}</span>
      </h2>
      <p className="mt-4 max-w-md text-pretty text-sand-300 leading-relaxed">
        We want to get to know you. This quick application helps us understand
        what you&apos;d bring to camp, whether you&apos;re a dusty veteran or
        this is your first burn. We&apos;re not looking for a resume. We&apos;re
        looking for people who show up, contribute, and give a shit.
      </p>

      <div className="mt-8 max-w-md border-t border-sand-400/15 pt-6 text-left">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-sand-200">
          What to expect at <span className="font-brand">NODE</span>
        </h3>
        <p className="mt-2 text-pretty text-sm leading-relaxed text-sand-300">
          NODE is a participation camp. We build together, clean together, and
          look out for each other. Everyone works a few fun shifts, everyone
          contributes. There are <em>no spectators</em>.
        </p>
        <p className="mt-3 text-pretty text-sm leading-relaxed text-sand-300">
          We provide a third space for Node and all burners; morning coffee &amp; yoga,
          a daytime party, the annual Hip Hop BBQ, and art car takeovers.
        </p>
        <ul className="mt-3 space-y-1.5 text-pretty text-sm text-sand-300">
          <li className="flex items-start gap-2">
            <span className="mt-0.5 text-pink-400">•</span>
            <span>Camp dues cover shared infrastructure, water, two meals a day, and most services. Please pay on time. Sponsorship and reduced dues are available through the Node Foundation.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 text-pink-400">•</span>
            <span>You&apos;ll pre-select volunteer shifts to help Node come to life. All campers will participate in equal shifts but there&apos;s plenty of variety and opportunities to pitch in.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 text-pink-400">•</span>
            <span>Consent is sacred. Zero-strike policy, no exceptions.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 text-pink-400">•</span>
            <span>Leave no trace. We leave the playa better than we found it as all campers are expected to help strike.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 text-pink-400">•</span>
            <span>You show up to community calls before the burn and show up in BRC ready to work, play, and build something real. Work hard, play harder.</span>
          </li>
        </ul>
      </div>

      <p className="mt-6 max-w-md text-sm text-pink-400 leading-relaxed">
        You will be required to upload a 1-2 minute video during the application.
        If you are not ready to record your video, please come back when you are.
      </p>
    </div>
  );
}

function PersonalStep({ form, update, errors }: FormStepProps) {
  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-bold text-sand-100">Personal Info</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="apply-firstName" className="text-sand-300">First Name *</Label>
          <Input
            id="apply-firstName"
            autoComplete="given-name"
            value={form.firstName}
            onChange={(e) => update("firstName", e.target.value)}
            placeholder="Jane"
            maxLength={100}
            required
            {...fieldAria("firstName", errors)}
          />
          <FieldError field="firstName" errors={errors} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="apply-lastName" className="text-sand-300">Last Name *</Label>
          <Input
            id="apply-lastName"
            autoComplete="family-name"
            value={form.lastName}
            onChange={(e) => update("lastName", e.target.value)}
            placeholder="Doe"
            maxLength={100}
            required
            {...fieldAria("lastName", errors)}
          />
          <FieldError field="lastName" errors={errors} />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="apply-email" className="text-sand-300">Email *</Label>
        <Input
          id="apply-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={form.email}
          onChange={(e) => update("email", e.target.value)}
          placeholder="you@example.com"
          required
          {...fieldAria("email", errors)}
        />
        <FieldError field="email" errors={errors} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="apply-phone" className="text-sand-300">Phone (optional)</Label>
        <Input
          id="apply-phone"
          type="tel"
          autoComplete="tel"
          value={form.phone}
          onChange={(e) => update("phone", e.target.value)}
          placeholder="+1 (555) 000-0000"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="apply-playaName" className="text-sand-300">Playa Name (optional)</Label>
        <Input
          id="apply-playaName"
          value={form.playaName}
          onChange={(e) => update("playaName", e.target.value)}
          placeholder="Your playa name"
          maxLength={100}
        />
      </div>
    </div>
  );
}

const choiceClass = (selected: boolean) =>
  selected
    ? "border-pink-500 bg-pink-500/20 text-pink-300"
    : "border-blue-900/30 bg-blue-900/10 text-sand-300 hover:bg-blue-900/20";

function ExperienceStep({ form, update, errors }: FormStepProps) {
  const recentYears = BURN_YEARS.slice(0, RECENT_YEAR_COUNT);
  const earlierYears = BURN_YEARS.slice(RECENT_YEAR_COUNT);
  const [showEarlier, setShowEarlier] = useState(false);
  // A restored draft may already hold older years; never hide a selection.
  const earlierOpen =
    showEarlier || form.yearsAttended.some((y) => earlierYears.includes(y));

  function toggleYear(year: string) {
    const current = form.yearsAttended;
    if (current.includes(year)) {
      update("yearsAttended", current.filter((y) => y !== year));
    } else {
      update("yearsAttended", [...current, year]);
    }
  }

  const yearChip = (year: string) => {
    const selected = form.yearsAttended.includes(year);
    return (
      <button
        key={year}
        type="button"
        aria-pressed={selected}
        onClick={() => toggleYear(year)}
        className={`min-h-11 min-w-[4.25rem] rounded-md border px-3 py-2 text-sm font-medium tabular-nums transition-colors ${choiceClass(selected)}`}
      >
        {year}
      </button>
    );
  };

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-bold text-sand-100">Burn Experience</h2>

      {/* Question 1: Have you been to Burning Man? */}
      <div className="space-y-3">
        <p id="apply-beenToBm-label" className="text-sm font-medium text-sand-300">
          Have you been to Burning Man before? *
        </p>
        <div
          id="apply-beenToBm"
          role="radiogroup"
          aria-labelledby="apply-beenToBm-label"
          tabIndex={-1}
          className="flex gap-3 outline-none"
          {...fieldAria("beenToBm", errors)}
        >
          <button
            type="button"
            role="radio"
            aria-checked={form.beenToBm === true}
            onClick={() => update("beenToBm", true)}
            className={`min-h-11 flex-1 rounded-xl border px-4 py-3 text-sm font-medium transition-colors ${choiceClass(form.beenToBm === true)}`}
          >
            Yes
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={form.beenToBm === false}
            onClick={() => { update("beenToBm", false); update("yearsAttended", []); }}
            className={`min-h-11 flex-1 rounded-xl border px-4 py-3 text-sm font-medium transition-colors ${choiceClass(form.beenToBm === false)}`}
          >
            No, this is my first
          </button>
        </div>
        <FieldError field="beenToBm" errors={errors} />
      </div>

      {/* Yes → year selector + previous camps */}
      {form.beenToBm === true && (
        <div className="animate-in fade-in slide-in-from-top-4 space-y-5">
          <div className="space-y-3">
            <p id="apply-yearsAttended-label" className="text-sm font-medium text-sand-300">
              Which years did you attend? *
            </p>
            <div
              id="apply-yearsAttended"
              role="group"
              aria-labelledby="apply-yearsAttended-label"
              tabIndex={-1}
              className="space-y-2 outline-none"
            >
              <div className="flex flex-wrap gap-2">{recentYears.map(yearChip)}</div>
              {earlierOpen ? (
                <div className="flex flex-wrap gap-2">{earlierYears.map(yearChip)}</div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowEarlier(true)}
                  className="min-h-11 text-sm font-medium text-pink-400 underline underline-offset-4 hover:text-pink-300"
                >
                  Show {earlierYears[0]} and earlier
                </button>
              )}
            </div>
            {form.yearsAttended.length > 0 && (
              <p className="text-xs text-sand-400" aria-live="polite">
                {form.yearsAttended.length} year{form.yearsAttended.length !== 1 ? "s" : ""} selected
              </p>
            )}
            <FieldError field="yearsAttended" errors={errors} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="apply-previousCamps" className="text-sand-300">Previous camps or communities *</Label>
            <Textarea
              id="apply-previousCamps"
              value={form.previousCamps}
              onChange={(e) => update("previousCamps", e.target.value)}
              placeholder="Tell us about camps you've been part of and why you're looking for something new..."
              className="min-h-[100px] placeholder:text-sand-500"
              maxLength={2000}
              {...fieldAria("previousCamps", errors)}
            />
            <FieldError field="previousCamps" errors={errors} />
          </div>
        </div>
      )}

      {/* No → 10 Principles */}
      {form.beenToBm === false && (
        <div className="animate-in fade-in slide-in-from-top-4 space-y-4">
          <div className="space-y-2">
            <p id="apply-favoritePrinciple-label" className="text-sm font-medium text-sand-300">
              The 10 Principles of Burning Man — which resonates with you the most? *
            </p>
            <p className="text-xs text-sand-400">
              Tap one to pick it and read what it means. You can change your mind.
            </p>
            <div
              id="apply-favoritePrinciple"
              role="radiogroup"
              aria-labelledby="apply-favoritePrinciple-label"
              tabIndex={-1}
              className="mt-2 grid grid-cols-1 gap-2 outline-none"
            >
              {TEN_PRINCIPLES.map((p) => {
                const selected = form.favoritePrinciple === p.name;
                return (
                  <button
                    key={p.name}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => update("favoritePrinciple", p.name)}
                    className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${choiceClass(selected)}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        selected ? "border-pink-400" : "border-sand-500"
                      }`}
                    >
                      {selected && <span className="h-2 w-2 rounded-full bg-pink-400" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{p.name}</span>
                      {selected && (
                        <span className="mt-1.5 block text-xs leading-relaxed text-sand-300">
                          {p.description}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            <FieldError field="favoritePrinciple" errors={errors} />
          </div>

          {form.favoritePrinciple && (
            <div className="animate-in fade-in slide-in-from-top-4 space-y-2">
              <Label htmlFor="apply-principleReason" className="text-sand-300">
                Why does {form.favoritePrinciple} matter to you? *
              </Label>
              <Textarea
                id="apply-principleReason"
                value={form.principleReason}
                onChange={(e) => update("principleReason", e.target.value)}
                placeholder="No wrong answers here..."
                className="min-h-[100px] placeholder:text-sand-500"
                maxLength={2000}
                {...fieldAria("principleReason", errors)}
              />
              <FieldError field="principleReason" errors={errors} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ContributionStep({ form, update, errors }: FormStepProps) {
  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-bold text-sand-100">What You Bring</h2>
      <div className="space-y-2">
        <Label htmlFor="apply-skills" className="text-sand-300">What skills do you bring to camp? *</Label>
        <Textarea
          id="apply-skills"
          value={form.skills}
          onChange={(e) => update("skills", e.target.value)}
          placeholder="Construction, cooking, DJing, yoga instruction, massage, sound healing, bartending, large-scale art, medical/first aid, electrical, heavy machinery, photography, hair/makeup, mixology, event production..."
          className="min-h-[80px] placeholder:text-sand-500"
          maxLength={2000}
          required
          {...fieldAria("skills", errors)}
        />
        <FieldError field="skills" errors={errors} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="apply-referredBy" className="text-sand-300">Who from NODE referred you? *</Label>
        <Input
          id="apply-referredBy"
          value={form.referredBy}
          onChange={(e) => update("referredBy", e.target.value)}
          placeholder="Name of your connection to camp" className="placeholder:text-sand-500"
          maxLength={200}
          required
          aria-describedby={errors.referredBy ? "apply-referredBy-error" : "apply-referredBy-hint"}
          aria-invalid={errors.referredBy ? true : undefined}
        />
        <p id="apply-referredBy-hint" className="text-xs text-sand-400">
          NODE grows by referral. We&apos;ll check in with them about you.
        </p>
        <FieldError field="referredBy" errors={errors} />
      </div>
    </div>
  );
}

function VideoStep({ form, update, errors }: FormStepProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [showRecorder, setShowRecorder] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    const ua = navigator.userAgent;
    const mobile = /iPhone|iPad|iPod|Android/i.test(ua);
    setIsMobile(mobile);
  }, []);

  // Manage blob URL lifecycle to prevent memory leaks
  useEffect(() => {
    if (form.videoFile) {
      const url = URL.createObjectURL(form.videoFile);
      setTimeout(() => setPreviewUrl(url), 0);
      return () => URL.revokeObjectURL(url);
    }
    setTimeout(() => setPreviewUrl(null), 0);
  }, [form.videoFile]);

  // Cleanup stream on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const getSupportedMimeType = () => {
    const types = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
      "video/mp4;codecs=h264,aac",
      "video/mp4",
    ];
    for (const type of types) {
      if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    return "";
  };

  const releaseCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  // Step 1: turn the camera on so applicants can see themselves and settle
  // in before anything is being recorded.
  const openCamera = async () => {
    if (!getSupportedMimeType()) {
      toast.error(
        "Your browser can't record video here. Upload a video file instead."
      );
      return;
    }
    setShowRecorder(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: true,
      });
      streamRef.current = stream;
      setCameraReady(true);
    } catch (err) {
      console.error("Error accessing camera:", err);
      const msg =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Camera and microphone are blocked. Allow them in your browser settings, or upload a video file instead."
          : "We couldn't reach your camera or microphone. Check that nothing else is using them, or upload a video file instead.";
      toast.error(msg);
      setShowRecorder(false);
    }
  };

  // Attach the live stream once the preview element exists.
  useEffect(() => {
    if (cameraReady && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraReady]);

  // Step 2: record from the already-open camera.
  const startRecording = () => {
    const stream = streamRef.current;
    const mimeType = getSupportedMimeType();
    if (!stream || !mimeType) return;

    const mediaRecorder = new MediaRecorder(stream, { mimeType });
    mediaRecorderRef.current = mediaRecorder;
    chunksRef.current = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        chunksRef.current.push(e.data);
      }
    };

    mediaRecorder.onstop = () => {
      const recordedType = mediaRecorder.mimeType || mimeType;
      const baseType = recordedType.split(";")[0];
      const ext = baseType === "video/mp4" ? "mp4" : "webm";
      const blob = new Blob(chunksRef.current, { type: baseType });
      const file = new File([blob], `node-application-video.${ext}`, {
        type: baseType,
      });
      update("videoFile", file);
      releaseCamera();
      setShowRecorder(false);
    };

    mediaRecorder.onerror = () => {
      toast.error("The recording stopped unexpectedly. Try again, or upload a video file instead.");
      releaseCamera();
      setIsRecording(false);
      setShowRecorder(false);
    };

    mediaRecorder.start();
    setElapsed(0);
    setIsRecording(true);
  };

  // Running clock while recording, so "1-2 minutes" is something you can see.
  useEffect(() => {
    if (!isRecording) return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const cancelRecording = () => {
    releaseCamera();
    setIsRecording(false);
    setShowRecorder(false);
  };

  const resetVideo = () => {
    update("videoFile", null);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedTypes = ["video/mp4", "video/webm", "video/quicktime", "video/x-msvideo"];
    if (!allowedTypes.includes(file.type) && !file.name.match(/\.(mp4|webm|mov|avi)$/i)) {
      toast.error("Please upload an MP4, WebM, or MOV video file.");
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      toast.error("Video must be under 200MB.");
      return;
    }
    update("videoFile", file);
  };

  return (
    <div className="space-y-5">
      <div className="text-center">
        <Video className="mx-auto mb-4 h-12 w-12 text-pink-400" />
        <h2 className="text-2xl font-bold text-sand-100">Video Intro</h2>
        <p className="mt-2 text-sand-300 text-sm">
          We want to meet the real you. Record or upload a short video (1-2 min) introducing yourself.
        </p>
      </div>
      <div className="space-y-4 rounded-xl border border-blue-900/30 bg-blue-900/10 p-4 sm:p-6">
        <div className="space-y-3 text-sm text-sand-200">
          <p className="font-semibold text-pink-400">Answer these prompts:</p>
          <ol className="list-decimal list-inside space-y-2 ml-2">
            <li>Who are you and what do you bring to the table?</li>
            <li>Why do you want to go to Burning Man?</li>
            <li>Why do you want to camp with NODE?</li>
          </ol>
          <p className="text-sand-400 text-xs mt-2">Show us your personality — we care about vibe.</p>
        </div>

        <div
          id="apply-videoFile"
          tabIndex={-1}
          className="mt-6 border-2 border-dashed border-blue-900/50 rounded-lg overflow-hidden transition-colors outline-none"
        >
          {form.videoFile && previewUrl ? (
            <div className="p-4 flex flex-col items-center space-y-4 bg-blue-950/30">
              <video
                src={previewUrl}
                controls
                className="w-full max-w-sm rounded-lg border border-blue-900/50"
              />
              <div className="flex items-center gap-3 w-full max-w-sm">
                <div className="flex-1 p-3 bg-blue-950/80 rounded-md flex items-center justify-between">
                  <span className="text-sm text-sand-200 truncate pr-4">
                    {form.videoFile.name}
                  </span>
                  <span className="text-xs text-emerald-400 font-medium whitespace-nowrap">
                    Ready
                  </span>
                </div>
                <Button
                  variant="outline"
                  className="h-11 shrink-0 border-blue-800 hover:bg-red-500/10 hover:text-red-300"
                  onClick={resetVideo}
                >
                  <RotateCcw className="h-4 w-4" />
                  Redo
                </Button>
              </div>
            </div>
          ) : showRecorder ? (
            <div className="p-4 flex flex-col items-center space-y-4 bg-blue-950/30">
              <div className="relative w-full max-w-sm aspect-video bg-black rounded-lg overflow-hidden border border-blue-900/50">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
                {!cameraReady && (
                  <p className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-sand-300">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Starting your camera…
                  </p>
                )}
                {isRecording && (
                  <div
                    role="timer"
                    aria-label="Recording time"
                    className="absolute top-3 right-3 flex items-center gap-2 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold tabular-nums text-white"
                  >
                    <span className="h-2 w-2 rounded-full bg-red-500 motion-safe:animate-pulse" />
                    {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
                  </div>
                )}
              </div>
              <p className="text-xs text-sand-400" aria-live="polite">
                {isRecording
                  ? "Recording. Aim for 1 to 2 minutes, then hit Stop."
                  : cameraReady
                    ? "Nothing is being recorded yet. Start when you're ready."
                    : "Your browser may ask for camera and microphone access."}
              </p>
              <div className="flex items-center gap-4">
                {!isRecording ? (
                  <>
                    <Button
                      variant="ghost"
                      className="h-11 text-sand-300 hover:text-sand-100"
                      onClick={cancelRecording}
                    >
                      Cancel
                    </Button>
                    <Button
                      onClick={startRecording}
                      disabled={!cameraReady}
                      className="h-11 rounded-full bg-red-600 px-5 font-medium text-white hover:bg-red-700"
                    >
                      <Circle className="h-3.5 w-3.5 fill-current" />
                      Start recording
                    </Button>
                  </>
                ) : (
                  <Button
                    onClick={stopRecording}
                    className="h-11 rounded-full bg-red-600 px-6 font-medium text-white hover:bg-red-700"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop
                  </Button>
                )}
              </div>
            </div>
          ) : isMobile ? (
            <div className="p-4 flex items-center justify-center sm:p-8">
              <Input
                type="file"
                accept="video/*"
                className="hidden"
                id="video-upload"
                onChange={handleFileUpload}
              />
              <Label
                htmlFor="video-upload"
                className="flex items-center justify-center w-full h-16 px-6 font-medium text-sm rounded-md border border-blue-800 bg-blue-950/50 cursor-pointer hover:bg-pink-500/20 hover:text-pink-400 hover:border-pink-500/50 transition-colors"
              >
                <Video className="mr-3 h-5 w-5" />
                Record or Upload Video
              </Label>
            </div>
          ) : (
            <div className="p-4 flex flex-col md:flex-row items-center justify-center gap-4 hover:bg-blue-900/10 sm:p-8">
              <Button
                variant="outline"
                className="w-full md:w-auto border-blue-800 bg-blue-950/50 hover:bg-pink-500/20 hover:text-pink-400 hover:border-pink-500/50 h-16 px-6"
                onClick={openCamera}
              >
                <Camera className="mr-3 h-5 w-5" />
                Record Now
              </Button>

              <div className="text-sand-500 text-sm font-medium">OR</div>

              <div className="relative w-full md:w-auto">
                <Input
                  type="file"
                  accept="video/*"
                  className="hidden"
                  id="video-upload"
                  onChange={handleFileUpload}
                />
                <Label
                  htmlFor="video-upload"
                  className="flex items-center justify-center w-full md:w-auto h-16 px-6 font-medium text-sm rounded-md border border-blue-800 bg-blue-950/50 cursor-pointer hover:bg-pink-500/20 hover:text-pink-400 hover:border-pink-500/50 transition-colors"
                >
                  <Video className="mr-3 h-5 w-5" />
                  Upload Video
                </Label>
              </div>
            </div>
          )}
        </div>
        {!form.videoFile && !errors.videoFile && (
          <p className="text-center text-sm text-sand-300">
            Your video is required to submit. Max 200MB.
          </p>
        )}
        <div className="text-center">
          <FieldError field="videoFile" errors={errors} />
        </div>
      </div>
    </div>
  );
}

function UploadProgress({
  state,
  onRetry,
}: {
  state: VideoUploadState;
  onRetry: () => void;
}) {
  if (state.status === "idle") {
    return (
      <p className="flex items-center justify-center gap-2 text-sm text-sand-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        Starting video upload…
      </p>
    );
  }

  if (state.status === "failed") {
    return (
      <div className="w-full max-w-sm rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-300">
        <div className="flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-medium">
              {state.error ?? "Something interrupted the upload."}
            </p>
            <p className="mt-1 text-xs text-amber-200">
              Your answers are saved. Retry to send the video; if it keeps
              failing, stay on this page and try a different connection.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          onClick={onRetry}
          className="mt-3 w-full rounded-md bg-amber-500/20 text-amber-100 hover:bg-amber-500/30 border border-amber-500/30"
        >
          Retry upload
        </Button>
      </div>
    );
  }

  if (state.status === "done") {
    return (
      <p className="flex items-center gap-2 text-sm text-emerald-400">
        <CheckCircle className="h-4 w-4" />
        Video uploaded and saved.
      </p>
    );
  }

  const pct = state.bytesTotal
    ? Math.min(99, (state.bytesUploaded / state.bytesTotal) * 100)
    : 0;
  const remaining = state.bytesTotal - state.bytesUploaded;
  const eta =
    state.bytesPerSecond > 0 ? remaining / state.bytesPerSecond : Infinity;
  const speedText =
    state.bytesPerSecond > 0
      ? `${formatBytes(state.bytesPerSecond)}/s`
      : null;

  return (
    <div className="w-full max-w-sm space-y-2">
      <Progress value={pct} className="h-2 bg-blue-900/50" />
      <div className="flex items-center justify-between text-xs text-sand-400">
        <span>
          {state.status === "preparing"
            ? "Preparing upload…"
            : `${formatBytes(state.bytesUploaded)} / ${formatBytes(
                state.bytesTotal
              )}`}
        </span>
        <span className="text-sand-500">
          {state.status === "preparing"
            ? ""
            : [speedText, eta !== Infinity ? `~${formatDuration(eta)} left` : null]
                .filter(Boolean)
                .join(" · ")}
        </span>
      </div>
    </div>
  );
}

function ReviewStep({ form }: { form: ApplyFormData }) {
  const fields = [
    { label: "Name", value: `${form.firstName} ${form.lastName}` },
    { label: "Email", value: form.email },
    { label: "Phone", value: form.phone || "—" },
    { label: "Playa Name", value: form.playaName || "—" },
    {
      label: "Years Attended",
      value:
        form.yearsAttended.length > 0
          ? form.yearsAttended.slice().sort().join(", ")
          : "Virgin Burner",
    },
    ...(form.yearsAttended.length === 0
      ? [
        {
          label: "Favorite Principle",
          value: form.favoritePrinciple || "—",
        },
        {
          label: "Reason",
          value: form.principleReason || "—",
        }
      ]
      : [{ label: "Previous Camps", value: form.previousCamps || "—" }]),
    { label: "Skills", value: form.skills || "—" },
    { label: "Referred By", value: form.referredBy || "—" },
    { label: "Video", value: form.videoFile ? "Ready to upload" : "—" },
  ];

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-bold text-sand-100">Review</h2>
      <p className="text-sm text-sand-400">
        Look everything over before you submit. Your video will finish
        uploading on the next screen.
      </p>
      <div className="space-y-3">
        {fields.map((f) => (
          <div key={f.label}>
            <p className="text-xs font-medium text-pink-400">{f.label}</p>
            <p className="mt-0.5 text-sm text-sand-200">{f.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

type ConfirmStepProps = {
  uploadState: VideoUploadState;
  hasVideo: boolean;
  onRetry: () => void;
};

function ConfirmStep({ uploadState, hasVideo, onRetry }: ConfirmStepProps) {
  // The committee decides on the video, so the application isn't "done"
  // until it has landed. Three honest states: still uploading, failed, done.
  const phase: "uploading" | "failed" | "done" = !hasVideo
    ? "done"
    : uploadState.status === "done"
      ? "done"
      : uploadState.status === "failed"
        ? "failed"
        : "uploading";

  return (
    <div className="flex flex-col items-center text-center">
      <div aria-live="polite" className="flex flex-col items-center">
        {phase === "uploading" && (
          <>
            <Loader2 className="mb-4 h-14 w-14 text-pink-400 motion-safe:animate-spin" />
            <h2 className="text-3xl font-bold text-sand-100">
              Keep this page open.
            </h2>
            <p className="mt-4 max-w-sm text-sand-300">
              Your answers are saved. Your video is still uploading, and we
              can&apos;t review you without it. Don&apos;t close this tab or
              switch apps until it finishes.
            </p>
          </>
        )}
        {phase === "failed" && (
          <>
            <AlertCircle className="mb-4 h-14 w-14 text-amber-400" />
            <h2 className="text-3xl font-bold text-sand-100">
              Your video didn&apos;t make it.
            </h2>
            <p className="mt-4 max-w-sm text-sand-300">
              Your answers are saved, but we can&apos;t review you without
              the video. Send it again before you leave.
            </p>
          </>
        )}
        {phase === "done" && (
          <>
            <CheckCircle className="mb-4 h-16 w-16 text-pink-400" />
            <h2 className="text-3xl font-bold text-gradient-warm">
              You&apos;re in the queue.
            </h2>
            <p className="mt-4 max-w-sm text-sand-300">
              Thanks for applying. We&apos;ll review your application and get
              back to you within 2 weeks.
            </p>
          </>
        )}
      </div>

      {hasVideo && (
        <div className="mt-8 flex w-full max-w-sm justify-center">
          <UploadProgress state={uploadState} onRetry={onRetry} />
        </div>
      )}

      {phase === "done" && (
        <p className="mt-6 text-sm text-sand-400">
          Keep an eye on your email. You can close this page now.
        </p>
      )}
    </div>
  );
}
