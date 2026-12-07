"use client";

import { useI18n } from "@/i18n/I18nProvider";
import { AppShell, Card } from "./AppShell";

type Doc = "terms" | "privacy" | "cancellation";
type Section = [string, string[]];

const DRAFT = {
  en: "Draft for the demo version. These terms must be reviewed by a lawyer in Bangladesh before Sylhet Ride takes real bookings.",
  bn: "ডেমো সংস্করণের খসড়া। আসল বুকিং নেওয়ার আগে বাংলাদেশের একজন আইনজীবী দিয়ে এই শর্তাবলি যাচাই করাতে হবে।",
};

const CONTENT: Record<Doc, { en: { title: string; sections: Section[] }; bn: { title: string; sections: Section[] } }> = {
  terms: {
    en: {
      title: "Terms & Conditions",
      sections: [
        ["The service", ["Sylhet Ride is a booking platform that connects passengers with independent, verified drivers of CNG auto-rickshaws, motorcycles and Noah / Hiace microbuses. Pickups are within Sylhet District; microbus and pre-booked motorcycle trips may go anywhere in Bangladesh."]],
        ["Your account", ["You log in with a Bangladesh mobile number verified by a one-time code. Keep your phone secure and never share your code.", "Noah and Hiace bookings also need your voter ID (NID) number, stored encrypted."]],
        ["Fares", ["You see the estimated fare before you book. It is based on road distance and the fare table in force. The fare only changes for a disclosed reason and only after you approve it.", "During the demo, fares are examples and not official rates."]],
        ["Payment", ["You can pay the driver in cash, or online by bKash, Nagad, Rocket or card where these are switched on. Online payments are only marked paid after the payment provider confirms them."]],
        ["Conduct and safety", ["Passengers and drivers must treat each other with respect. Harassment, violence, fraud or damage can lead to the account being suspended and, where needed, reported to the police.", "Give your trip PIN to the driver only after checking the vehicle number. Use SOS or call 999 in an emergency."]],
        ["Ratings and complaints", ["Passengers and drivers rate each other after each trip. You can lodge a complaint about any ride from your account; our team replies there."]],
        ["Liability", ["Drivers are independent transport providers. Sylhet Ride checks their documents but does not own the vehicles. Our liability is limited to what the law of Bangladesh allows."]],
      ],
    },
    bn: {
      title: "শর্তাবলি",
      sections: [
        ["সেবা", ["সিলেট রাইড একটি বুকিং প্ল্যাটফর্ম যা যাত্রীদের যাচাই করা স্বতন্ত্র সিএনজি, মোটরসাইকেল এবং নোয়া / হায়েস চালকদের সাথে যুক্ত করে। পিকআপ সিলেট জেলার ভেতরে; মাইক্রোবাস এবং আগাম বুক করা মোটরসাইকেল বাংলাদেশের যেকোনো জায়গায় যেতে পারে।"]],
        ["আপনার অ্যাকাউন্ট", ["এককালীন কোড দিয়ে যাচাই করা বাংলাদেশি মোবাইল নম্বরে লগ ইন করবেন। ফোন নিরাপদ রাখুন এবং কোড কাউকে দেবেন না।", "নোয়া ও হায়েস বুকিংয়ের জন্য আপনার জাতীয় পরিচয়পত্র (NID) নম্বরও লাগবে, যা এনক্রিপ্ট করে রাখা হয়।"]],
        ["ভাড়া", ["বুক করার আগেই আনুমানিক ভাড়া দেখতে পাবেন। এটি রাস্তার দূরত্ব ও চালু ভাড়ার তালিকা অনুযায়ী হিসাব হয়। ভাড়া শুধু জানানো কারণে এবং আপনার অনুমতি নিয়েই বদলাতে পারে।", "ডেমোর সময় ভাড়াগুলো উদাহরণ মাত্র, সরকারি ভাড়া নয়।"]],
        ["পেমেন্ট", ["চালককে নগদে, অথবা চালু থাকলে বিকাশ, নগদ, রকেট বা কার্ডে অনলাইনে ভাড়া দিতে পারেন। পেমেন্ট প্রতিষ্ঠান নিশ্চিত করার পরই অনলাইন পেমেন্ট সম্পন্ন ধরা হয়।"]],
        ["আচরণ ও নিরাপত্তা", ["যাত্রী ও চালক একে অপরের সাথে সম্মানজনক আচরণ করবেন। হয়রানি, সহিংসতা, প্রতারণা বা ক্ষতি করলে অ্যাকাউন্ট স্থগিত হতে পারে এবং প্রয়োজনে পুলিশকে জানানো হবে।", "গাড়ির নম্বর মিলিয়ে তবেই চালককে ট্রিপ পিন দিন। জরুরি প্রয়োজনে SOS চাপুন বা ৯৯৯-এ কল করুন।"]],
        ["রেটিং ও অভিযোগ", ["প্রতিটি ট্রিপের পর যাত্রী ও চালক একে অপরকে রেটিং দেন। অ্যাকাউন্ট থেকে যেকোনো রাইড নিয়ে অভিযোগ করতে পারেন; আমাদের দল সেখানেই উত্তর দেবে।"]],
        ["দায়", ["চালকরা স্বতন্ত্র পরিবহন সেবাদাতা। সিলেট রাইড তাঁদের কাগজপত্র যাচাই করে, তবে গাড়ির মালিক নয়। আমাদের দায় বাংলাদেশের আইন যতটুকু অনুমতি দেয় ততটুকু।"]],
      ],
    },
  },
  privacy: {
    en: {
      title: "Privacy Policy",
      sections: [
        ["What we collect", ["Passengers: mobile number, name, optional email, pickup and destination, ride history, ratings and complaints, and — for Noah / Hiace only — your NID number.", "Drivers: name, date of birth, NID and licence numbers, document images, vehicle details, and location while online or on a trip.", "Emergency contacts you choose to add."]],
        ["How we protect it", ["NID and licence numbers are encrypted; staff see only the last digits. Driver documents are stored privately and only authorised staff can open them — every view is logged.", "Driver location is collected only while they are online or on a trip. Passengers see the driver's location only during their ride; share links stop working when the trip ends."]],
        ["How we use it", ["To match rides, calculate fares, take payments, keep riders and drivers safe, handle complaints and meet legal requirements. We do not sell your data."]],
        ["Who sees it", ["Your driver sees your first name, pickup and destination, and can call you during the ride. You see your driver's name, photo, rating, vehicle number and phone during the ride.", "Payment providers (bKash, SSLCOMMERZ) receive what they need to take a payment. Authorities may receive data when the law requires it."]],
        ["Your choices", ["You can update your profile, remove emergency contacts and saved places at any time, and ask us to delete your account through Help & complaints."]],
      ],
    },
    bn: {
      title: "গোপনীয়তা নীতি",
      sections: [
        ["আমরা কী সংগ্রহ করি", ["যাত্রী: মোবাইল নম্বর, নাম, ঐচ্ছিক ইমেইল, পিকআপ ও গন্তব্য, রাইডের ইতিহাস, রেটিং ও অভিযোগ, এবং — শুধু নোয়া / হায়েসের জন্য — আপনার NID নম্বর।", "চালক: নাম, জন্ম তারিখ, NID ও লাইসেন্স নম্বর, কাগজপত্রের ছবি, গাড়ির তথ্য, এবং অনলাইনে বা ট্রিপে থাকার সময়ের অবস্থান।", "আপনি যেসব জরুরি যোগাযোগ যোগ করেন।"]],
        ["আমরা কীভাবে সুরক্ষা দিই", ["NID ও লাইসেন্স নম্বর এনক্রিপ্ট করা থাকে; কর্মীরা শুধু শেষ কয়েকটি অঙ্ক দেখেন। চালকের কাগজপত্র গোপনে রাখা হয় এবং শুধু অনুমোদিত কর্মীরা খুলতে পারেন — প্রতিবার দেখা লগ করা হয়।", "চালক অনলাইনে বা ট্রিপে থাকলেই শুধু অবস্থান নেওয়া হয়। যাত্রী শুধু নিজের রাইডের সময় চালকের অবস্থান দেখেন; ট্রিপ শেষ হলে শেয়ার লিংক বন্ধ হয়ে যায়।"]],
        ["আমরা কীভাবে ব্যবহার করি", ["রাইড মেলানো, ভাড়া হিসাব, পেমেন্ট নেওয়া, যাত্রী ও চালকের নিরাপত্তা, অভিযোগ সমাধান এবং আইনি প্রয়োজন মেটাতে। আমরা আপনার তথ্য বিক্রি করি না।"]],
        ["কারা দেখতে পায়", ["আপনার চালক আপনার নামের প্রথম অংশ, পিকআপ ও গন্তব্য দেখেন এবং রাইডের সময় কল করতে পারেন। আপনি রাইডের সময় চালকের নাম, ছবি, রেটিং, গাড়ির নম্বর ও ফোন দেখতে পান।", "পেমেন্ট প্রতিষ্ঠান (বিকাশ, SSLCOMMERZ) পেমেন্টের জন্য যতটুকু দরকার ততটুকু পায়। আইন অনুযায়ী প্রয়োজনে কর্তৃপক্ষ তথ্য পেতে পারে।"]],
        ["আপনার পছন্দ", ["যেকোনো সময় প্রোফাইল আপডেট, জরুরি যোগাযোগ ও সংরক্ষিত জায়গা মুছতে পারেন, এবং সাহায্য ও অভিযোগ থেকে অ্যাকাউন্ট মুছে ফেলার অনুরোধ করতে পারেন।"]],
      ],
    },
  },
  cancellation: {
    en: {
      title: "Cancellation Policy",
      sections: [
        ["Passengers", ["You can cancel free of charge while we are still looking for a driver, and any pre-booking before it is sent to drivers.", "You can also cancel after a driver accepts, up until the trip starts. There is currently no cancellation fee. If we introduce one, it will be shown before you confirm cancelling.", "Once the trip has started it can't be cancelled in the app — ask the driver to end the trip, or use SOS / Help if something is wrong."]],
        ["Drivers", ["Drivers can cancel before the trip starts, giving a reason. Frequent cancellations are reviewed and can lead to suspension."]],
        ["Automatic cancellation", ["If no driver accepts in time, the request is cancelled automatically and you are not charged. A pre-booking that can't be matched within 30 minutes of the pickup time is cancelled and you are told by SMS / notification."]],
        ["Refunds", ["Online payments for rides that should not have been charged are refunded to the same bKash / card / wallet. Contact us through Help & complaints with your booking reference."]],
      ],
    },
    bn: {
      title: "বাতিলের নীতি",
      sections: [
        ["যাত্রী", ["চালক খোঁজার সময় বিনা খরচে বাতিল করতে পারেন, এবং আগাম বুকিং চালকদের কাছে পাঠানোর আগে বিনা খরচে বাতিল করতে পারেন।", "চালক গ্রহণ করার পরও যাত্রা শুরুর আগ পর্যন্ত বাতিল করা যায়। এখন কোনো বাতিল ফি নেই। ভবিষ্যতে ফি চালু হলে বাতিল নিশ্চিত করার আগেই দেখানো হবে।", "যাত্রা শুরু হলে অ্যাপে বাতিল করা যায় না — চালককে যাত্রা শেষ করতে বলুন, বা সমস্যা হলে SOS / সাহায্য ব্যবহার করুন।"]],
        ["চালক", ["চালক যাত্রা শুরুর আগে কারণ জানিয়ে বাতিল করতে পারেন। বারবার বাতিল করলে যাচাই করা হয় এবং অ্যাকাউন্ট স্থগিত হতে পারে।"]],
        ["স্বয়ংক্রিয় বাতিল", ["সময়ের মধ্যে কোনো চালক গ্রহণ না করলে অনুরোধ নিজে থেকেই বাতিল হয় এবং কোনো টাকা কাটা হয় না। আগাম বুকিং পিকআপের ৩০ মিনিটের মধ্যে চালক না পেলে বাতিল হয় এবং এসএমএস / নোটিফিকেশনে জানানো হয়।"]],
        ["টাকা ফেরত", ["যে রাইডে টাকা কাটা উচিত ছিল না, তার অনলাইন পেমেন্ট একই বিকাশ / কার্ড / ওয়ালেটে ফেরত দেওয়া হয়। বুকিং নম্বরসহ সাহায্য ও অভিযোগ থেকে যোগাযোগ করুন।"]],
      ],
    },
  },
};

export function LegalPage({ doc }: { doc: Doc }) {
  const { locale } = useI18n();
  const c = CONTENT[doc][locale];
  return (
    <AppShell user={null}>
      <Card className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-extrabold text-charcoal">{c.title}</h1>
        <p className="mt-3 rounded-xl bg-tea/30 p-3 text-sm text-brand-950">{DRAFT[locale]}</p>
        {c.sections.map(([h, ps]) => (
          <section key={h} className="mt-6">
            <h2 className="text-lg font-bold text-charcoal">{h}</h2>
            {ps.map((p) => (
              <p key={p} className="mt-2 text-ink">{p}</p>
            ))}
          </section>
        ))}
      </Card>
    </AppShell>
  );
}
