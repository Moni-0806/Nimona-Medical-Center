import { useEffect, useRef, useState } from "react";
import { HeartPulse, MessageSquareQuote, Quote, Star, Stethoscope } from "lucide-react";
import { useI18n } from "../../i18n.jsx";

const testimonials = [
  {
    id: 1,
    name: "Dr. Sarah Johnson",
    roleKey: "testimonial.role.cardiologist",
    rating: 5,
    textKey: "testimonial.text.1",
    image: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80",
    type: "doctor",
  },
  {
    id: 2,
    name: "Michael Chen",
    roleKey: "testimonial.role.patient",
    rating: 5,
    textKey: "testimonial.text.2",
    image: "https://images.unsplash.com/photo-1607746882042-944635dfe10e?auto=format&fit=crop&w=400&q=80",
    type: "patient",
  },
  {
    id: 3,
    name: "Dr. Robert Martinez",
    roleKey: "testimonial.role.pediatrician",
    rating: 4,
    textKey: "testimonial.text.3",
    image: "https://images.unsplash.com/photo-1607746882042-944635dfe10e?auto=format&fit=crop&w=400&q=80",
    type: "doctor",
  },
  {
    id: 4,
    name: "Emily Williams",
    roleKey: "testimonial.role.patient",
    rating: 5,
    textKey: "testimonial.text.4",
    image: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80",
    type: "patient",
  },
  {
    id: 5,
    name: "Dr. Amanda Lee",
    roleKey: "testimonial.role.dermatologist",
    rating: 5,
    textKey: "testimonial.text.5",
    image: "https://images.unsplash.com/photo-1607746882042-944635dfe10e?auto=format&fit=crop&w=400&q=80",
    type: "doctor",
  },
  {
    id: 6,
    name: "David Thompson",
    roleKey: "testimonial.role.patient",
    rating: 5,
    textKey: "testimonial.text.6",
    image: "https://images.unsplash.com/photo-1607746882042-944635dfe10e?auto=format&fit=crop&w=400&q=80",
    type: "patient",
  },
];

const leftTestimonials = testimonials.filter((item) => item.type === "doctor");
const rightTestimonials = testimonials.filter((item) => item.type === "patient");

function TestimonialCard({ testimonial, direction, t }) {
  const renderStars = () => Array.from({ length: 5 }, (_, index) => (
    <span key={index} className={index < testimonial.rating ? "text-amber-400" : "text-slate-300"}>
      <Star className="h-3.5 w-3.5" fill={index < testimonial.rating ? "currentColor" : "none"} />
    </span>
  ));
  return (
    <article className={`home-testimonial-card relative mb-4 rounded-[18px] border border-slate-100 bg-white px-4 py-4 shadow-[0_8px_20px_rgba(15,23,42,.07)] transition-shadow hover:shadow-[0_12px_26px_rgba(15,23,42,.12)] ${direction === "left" ? "border-l-[3px] border-l-blue-500" : "border-l-[3px] border-l-emerald-500"}`}>
      <div className="flex items-center gap-3">
        <img src={testimonial.image} alt="" className="h-11 w-11 shrink-0 rounded-full border-2 border-white object-cover shadow-[0_0_0_2px_rgba(16,185,129,.2)]" loading="lazy" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h4 className={`truncate text-[11px] font-bold ${direction === "left" ? "text-blue-900" : "text-emerald-900"}`}>{testimonial.name}</h4>
              <p className="mt-0.5 text-[9px] font-medium text-slate-500">{t(testimonial.roleKey)}</p>
            </div>
            <div className="mt-0.5 flex shrink-0 items-center gap-0.5" aria-label={`${testimonial.rating} out of 5 stars`}>{renderStars()}</div>
          </div>
        </div>
      </div>
      <div className="relative mt-4 border-t border-slate-100 pt-3">
        <Quote className={`absolute right-0 top-2 h-5 w-5 ${direction === "left" ? "text-blue-100" : "text-emerald-100"}`} aria-hidden="true" />
        <p className="relative pr-5 text-[10px] italic leading-relaxed text-slate-700">&ldquo;{t(testimonial.textKey)}&rdquo;</p>
      </div>
    </article>
  );
}

export default function Testimonial() {
  const { t } = useI18n();
  const scrollRefLeft = useRef(null);
  const scrollRefRight = useRef(null);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const scrollLeft = scrollRefLeft.current;
    const scrollRight = scrollRefRight.current;
    if (!scrollLeft || !scrollRight) return undefined;
    let rafId;
    const smoothScroll = () => {
      if (!isPaused) {
        scrollLeft.scrollTop += 0.5;
        scrollRight.scrollTop += 0.5;
        if (scrollLeft.scrollTop >= scrollLeft.scrollHeight / 2) scrollLeft.scrollTop = 0;
        if (scrollRight.scrollTop >= scrollRight.scrollHeight / 2) scrollRight.scrollTop = 0;
      }
      rafId = requestAnimationFrame(smoothScroll);
    };
    rafId = requestAnimationFrame(smoothScroll);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused]);

  return (
    <section className="home-testimonial-section relative isolate overflow-hidden bg-[linear-gradient(135deg,#f5f9fc_0%,#edf6fc_55%,#eef9f5_100%)] px-4 py-10 sm:py-12">
      <div className="pointer-events-none absolute -left-24 top-0 h-64 w-64 rounded-full bg-blue-100/50 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-64 w-64 rounded-full bg-emerald-100/60 blur-3xl" />
      <div className="relative mx-auto max-w-[720px]">
        <header className="mb-7 text-center sm:mb-9">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-white/80 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-800 shadow-sm">
            <MessageSquareQuote size={15} />
            {t("testimonial.patientsCol")}
          </div>
          <h2 className="text-center text-[34px] font-bold leading-tight tracking-tight text-transparent bg-gradient-to-r from-blue-800 via-teal-700 to-emerald-600 bg-clip-text sm:text-[40px]">{t("testimonial.heading")}</h2>
          <p className="mx-auto mt-2 max-w-[600px] text-center text-[11px] leading-relaxed text-slate-600 sm:text-[12px]">{t("testimonial.sub")}</p>
          <div className="mx-auto mt-5 h-1 w-16 rounded-full bg-gradient-to-r from-blue-500 to-emerald-400" />
        </header>
        <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
          {[
            { ref: scrollRefLeft, items: leftTestimonials, direction: "left", title: t("testimonial.doctorsCol") },
            { ref: scrollRefRight, items: rightTestimonials, direction: "right", title: t("testimonial.patientsCol") },
          ].map((column) => (
            <div key={column.direction} className={`home-testimonial-column overflow-hidden rounded-[20px] border shadow-[0_12px_30px_rgba(15,23,42,.08)] backdrop-blur ${column.direction === "left" ? "border-blue-200/80" : "border-emerald-200/80"}`}>
              <h3 className={`flex h-12 items-center justify-center gap-2 text-[11px] font-bold ${column.direction === "left" ? "bg-gradient-to-r from-blue-50 to-sky-100 text-blue-900" : "bg-gradient-to-r from-emerald-50 to-teal-100 text-emerald-900"}`}>
                {column.direction === "left" ? <Stethoscope size={16} aria-hidden="true" /> : <HeartPulse size={16} aria-hidden="true" />}
                {column.title}
              </h3>
              <div
                ref={column.ref}
                className="h-[320px] overflow-hidden px-3 py-3"
                onMouseEnter={() => setIsPaused(true)}
                onMouseLeave={() => setIsPaused(false)}
                onFocus={() => setIsPaused(true)}
                onBlur={() => setIsPaused(false)}
              >
                <div>
                  {[...column.items, ...column.items].map((testimonial, index) => (
                    <TestimonialCard key={`${testimonial.id}-${index}`} testimonial={testimonial} direction={column.direction} t={t} />
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
