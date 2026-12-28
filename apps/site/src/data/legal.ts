/**
 * Privacy, terms and cookies. Based on the topics and positions of memoriesinprints.com, rewritten for business clients
 * and for what this website and the client portal really do. Change it when they start collecting, sharing or storing anything new.
 */
import { COMPANY, EMAIL } from "./site.ts";

/** A text is a paragraph, a list is bullets. */
export interface LegalPage {
  title: string;
  intro: string;
  sections: { h: string; body: (string | string[])[] }[];
}
export const UPDATED = "December 28, 2026";

const contact = { h: "Contact us", body: [`Email ${EMAIL} with any question about this page.`] };

export const LEGAL: Record<"privacy" | "terms" | "cookies", LegalPage> = {
  privacy: {
    title: "Privacy policy",
    intro: `This policy explains what ${COMPANY} (“Viora”, “we”) collects through this website and the Viora client portal, why, and the choices you have.`,
    sections: [
      {
        h: "What we collect",
        body: [
          [
            "Inquiries: your name, work email, company, country, type of business, and what you tell us about the work. A phone number or a link to files only if you add one.",
            "Portal accounts: your name, email address and time zone. You sign in with Google, so we never see your password.",
            "Work: briefs, files, proofs, comments, messages and approvals, with a record of who did what and when. These may reach us through the portal, email, or a shared folder or project tool agreed with you.",
            "Technical details: your IP address and browser type, used to keep sign-in and our forms secure.",
          ],
          "This website and the portal do not take card payments, so we do not collect card details here.",
        ],
      },
      {
        h: "How we use it",
        body: [
          ["Reply to your inquiry and prepare a proposal.", "Carry out, check and deliver your work.", "Send invitations and messages about your account or your jobs.", "Prevent misuse, and meet our legal obligations."],
          "We send marketing emails only if you have asked for them.",
        ],
      },
      {
        h: "Who we share it with",
        body: [
          "We do not sell or rent personal information. We share it only with:",
          [
            "Our own team members who need it for your work.",
            "Companies that run our services for us: website and server hosting, database, file storage, email delivery and Google sign-in.",
            "Authorities, when the law requires it.",
          ],
        ],
      },
      {
        h: "Your customers’ information",
        body: [
          "Files you send may contain information about your own customers or other people: for example, names in a publication, or photos and family details for memorial and wedding stationery. We use it only to do the work you asked for, on your instructions.",
          "On white-label work we keep our role confidential, and we do not use your customers’ details to contact or market to them. Please send only what the job needs, and make sure you are allowed to share it. If one of your customers asks us about their information, we will pass the request to you.",
        ],
      },
      {
        h: "How long we keep it",
        body: [
          "Inquiries stay in our mailbox for as long as we need them to follow up. When a job is closed in the portal, its proof files are deleted; the final files, the files you sent and the job history are kept so you can come back to them. You can ask us to delete your information sooner. We may need to keep some records for legal reasons, or as your written agreement requires.",
        ],
      },
      { h: "Security", body: ["Connections are encrypted, files are kept in private storage, and portal accounts are by invitation only. Each person sees only what their role allows. No online service is completely secure, so contact us right away if you think something is wrong."] },
      { h: "International clients", body: ["We work with clients globally, so your information may be stored or handled outside your country. Wherever that happens, we protect it as this policy describes and as the law that applies to it requires."] },
      {
        h: "Your rights",
        body: [
          "Depending on where you live, you may have the right to:",
          ["See the personal information we hold about you, or receive a copy.", "Have it corrected or deleted.", "Object to how we use it, or stop marketing emails.", "Complain to your local data protection authority."],
          `To use any of these, email ${EMAIL}. We may ask you to confirm who you are first.`,
        ],
      },
      { h: "Changes to this policy", body: ["If we change this policy, we will post the new version here with a new date."] },
      contact,
    ],
  },
  terms: {
    title: "Website terms",
    intro: `These terms cover your use of this website and the Viora client portal, both run by ${COMPANY} (“Viora”, “we”). They are written for businesses. If you have a written agreement with us, that agreement comes first wherever the two differ.`,
    sections: [
      {
        h: "Our services",
        body: [
          "We provide remote design services to businesses, including publishers, printers, agencies, corporate teams, funeral directors and stationery providers. We do not take orders from consumers or families directly.",
          "Our service is design only. Printing, physical fulfillment and shipping are not included. What this website says is general information, not a binding offer.",
        ],
      },
      {
        h: "Ways of working and fees",
        body: [
          "We agree the deliverables, schedule, file specifications, revisions, fees and payment terms with you in writing before work begins. Depending on what you need, that can be:",
          [
            "Project-based: defined work with agreed deliverables, milestones and fees.",
            "Monthly design support: recurring capacity for regular publications and ongoing needs.",
            "Overflow and urgent support: extra capacity for busy periods, subject to availability.",
            "Ongoing partnership: a long-term arrangement built around your volume and workflow.",
          ],
        ],
      },
      { h: "Changes to the work", body: ["Revisions are handled as agreed before work begins. If a request, brief or deadline goes beyond what was agreed, we will tell you about any effect on the schedule or fees before we continue."] },
      {
        h: "White-label work",
        body: [
          [
            "White-label work is delivered to you without our name on it, to present as part of your own service.",
            "You keep the relationship with your customers. We deal with your team, unless we agree something else in writing.",
            "We will not name you or show white-label work publicly without your written permission.",
            "Your agreement with your customers is between you and them.",
          ],
        ],
      },
      {
        h: "What we need from you",
        body: [
          [
            "Clear and correct instructions, text and images.",
            "The right to use everything you send us, including photos, logos, fonts and personal information.",
            "One set of combined feedback for each proof, from the contacts who can approve it.",
            "Replies and approvals in time to meet the agreed dates.",
          ],
        ],
      },
      {
        h: "Proofs and approval",
        body: [
          "We check layout, typography, images, dimensions and export settings against your brief, and send proofs for you to review. Facts, spelling of names, legal review, advertising approval and final sign-off stay with you.",
          "Once you approve a proof, we are not responsible for mistakes in it that were missed during your review. If we made a mistake that was not in the approved proof, we will correct it. Please check a sample with your printer before a full print run.",
        ],
      },
      { h: "Delivery dates", body: ["We work to the dates agreed with you. Dates can move if material or approvals arrive late, if the work changes, or because of something outside our control. Printing and distribution dates are yours to manage."] },
      {
        h: "Ownership",
        body: [
          "What you send us stays yours, including your templates and brand assets. Unless your written agreement says otherwise, designs we create remain ours until the work is paid for in full. After that, you may use the final files and supply them to your customers under your own brand. Source files, fonts and stock images follow your agreement and their own licenses.",
          "The content, design and logo of this website belong to us or our licensors and may not be reused without our permission.",
        ],
      },
      {
        h: "Cancellations and refunds",
        body: [
          "Our work is made to order. Unless your written agreement says otherwise, you can cancel a project before design begins, and payments for work already started are not refundable.",
          "Monthly support and ongoing partnerships end as set out in your agreement. Work done up to that date remains payable.",
        ],
      },
      {
        h: "Using the client portal",
        body: [
          [
            "Accounts are by invitation. Use your own account and do not share it.",
            "Tell us promptly if someone leaves your company or an account may have been misused.",
            "Do not upload anything unlawful or harmful, or try to reach information that is not yours.",
          ],
          "We may suspend an account that puts the portal or other clients at risk.",
        ],
      },
      { h: "Confidentiality", body: ["We treat your files and information as confidential and use them only for your work. We can also sign a non-disclosure agreement (NDA). Our privacy policy explains how we handle personal information."] },
      { h: "Our responsibility", body: ["To the extent the law allows, we are not responsible for errors in material you supplied, delays caused by other companies, or indirect losses such as lost profit. Nothing in these terms limits responsibility that cannot be limited by law."] },
      { h: "Law and disputes", body: ["Please contact us first, so we can try to settle any problem together. The law and courts that apply to your work are those named in your written agreement."] },
      { h: "Changes to these terms", body: ["If we change these terms, we will post the new version here with a new date."] },
      contact,
    ],
  },
  cookies: {
    title: "Cookie statement",
    intro: "Cookies are small text files that a website saves on your device. This page explains where we use them, and where we do not.",
    sections: [
      { h: "This website", body: ["The public website sets no cookies. It has no advertising, analytics or tracking tools."] },
      {
        h: "The client portal",
        body: [
          "The portal uses only what it needs to work:",
          [
            "Sign-in cookies, which keep you signed in and protect the sign-in itself. They are removed when you sign out, or expire if you stop using the portal.",
            "A draft of an unfinished request, saved in your browser so you do not lose it. It is removed when you send the request.",
          ],
        ],
      },
      { h: "Google sign-in", body: ["When you choose to sign in with Google, you visit Google’s own page, where Google uses its own cookies under its own policy."] },
      { h: "Managing cookies", body: ["You can delete or block cookies in your browser settings. This website will still work, but you will not be able to sign in to the portal."] },
      { h: "Changes to this statement", body: ["If we start using other cookies, we will update this page first and ask for your consent where the law requires it."] },
      contact,
    ],
  },
};
