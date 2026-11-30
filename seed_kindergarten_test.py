import os
import random
import string
from dotenv import load_dotenv
from supabase import create_client

load_dotenv(".env.local")

SUPABASE_URL = os.environ.get("VITE_SUPABASE_URL")
SERVICE_ROLE_KEY = os.environ.get("VITE_SUPABASE_SERVICE_ROLE_KEY")

if not SUPABASE_URL:
    raise ValueError("❌ שגיאה: חסר משתנה VITE_SUPABASE_URL בקובץ .env.local")
if not SERVICE_ROLE_KEY:
    raise ValueError("❌ שגיאה: חסר משתנה VITE_SUPABASE_SERVICE_ROLE_KEY בקובץ .env.local (חובה מפתח Service Role ליצירת משתמשי Auth)")

print(f"מתחבר ל-Supabase בכתובת: {SUPABASE_URL}")
supabase = create_client(SUPABASE_URL, SERVICE_ROLE_KEY)

# נתוני 15 ילדי הגן: 10 עם זוג הורים, 5 עם הורה יחידני (סה"כ 25 משתמשים)
KIDS_ROSTER = [
    # 10 זוגות הורים (20 משתמשים)
    {"kid": "נועם", "parents": [("עידן כהן", "אבא"), ("מאיה כהן", "אמא")]},
    {"kid": "אלה", "parents": [("רועי לוי", "אבא"), ("שירה לוי", "אמא")]},
    {"kid": "איתי", "parents": [("גיא מזרחי", "אבא"), ("נועה מזרחי", "אמא")]},
    {"kid": "מאיה", "parents": [("אלון פרץ", "אבא"), ("דנה פרץ", "אמא")]},
    {"kid": "אורי", "parents": [("תומר ביטון", "אבא"), ("הילה ביטון", "אמא")]},
    {"kid": "תמר", "parents": [("עומר אברהם", "אבא"), ("יעל אברהם", "אמא")]},
    {"kid": "דניאל", "parents": [("אסף דהן", "אבא"), ("מיכל דהן", "אמא")]},
    {"kid": "רוני", "parents": [("יובל אזולאי", "אבא"), ("קרן אזולאי", "אמא")]},
    {"kid": "ליה", "parents": [("דורון כץ", "אבא"), ("עדי כץ", "אמא")]},
    {"kid": "עומר", "parents": [("ניר שפירא", "אבא"), ("ליאת שפירא", "אמא")]},

    # 5 הורים יחידניים (5 משתמשים)
    {"kid": "יהלי", "parents": [("טל ברק", "אמא")]},
    {"kid": "אריאל", "parents": [("אורן גולן", "אבא")]},
    {"kid": "עלמה", "parents": [("רונית סגל", "אמא")]},
    {"kid": "גיא", "parents": [("שני הלוי", "אמא")]},
    {"kid": "מיכאל", "parents": [("אבישי רוזן", "אבא")]},
]

def generate_invite_code():
    return "QG-" + "".join(random.choices(string.ascii_uppercase + string.digits, k=6))

def run_simulation():
    try:
        invite_code = generate_invite_code()
        total_parents = sum(len(item["parents"]) for item in KIDS_ROSTER)

        print(f"🚀 יוצר קבוצת גן בדיקות חדשה (קוד הזמנה: {invite_code})...")
        group_res = supabase.table("groups").insert({
            "name": "גן שקד - כיתת בדיקות (QA)",
            "type": "kindergarten",
            "subtitle": f"{len(KIDS_ROSTER)} ילדים • {total_parents} הורים רשומים",
            "members_count": total_parents,
            "invite_code": invite_code,
            "enabled_tabs": [
                "announcements", "exchange", "events", "polls",
                "collections", "recommendations", "contacts", "tasks"
            ]
        }).execute()

        if not group_res.data:
            print(f"❌ שגיאה ביצירת הקבוצה: {group_res}")
            return

        group_id = group_res.data[0]["id"]
        print(f"✅ קבוצה נוצרה בהצלחה! ID: {group_id}")

        created_count = 0
        first_parent_label = ""

        for idx, entry in enumerate(KIDS_ROSTER, start=1):
            kid_name = entry["kid"]
            for p_idx, (parent_name, relation) in enumerate(entry["parents"], start=1):
                email = f"qa_kid{idx}_p{p_idx}@quietgroups.test"
                password = "TestUser123!"
                role_badge = f"{relation} של {kid_name}"

                user_id = None
                try:
                    res = supabase.auth.admin.create_user({
                        "email": email,
                        "password": password,
                        "email_confirm": True,
                        "user_metadata": {"display_name": parent_name}
                    })
                    if res and res.user:
                        user_id = res.user.id
                except Exception as auth_err:
                    print(f"⚠️ הערה ביצירת Auth עבור {email}: {auth_err} (מנסה לשלוף משתמש קיים...)")
                    try:
                        users_list = supabase.auth.admin.list_users()
                        existing = next((u for u in users_list if u.email == email), None)
                        if existing:
                            user_id = existing.id
                    except Exception as list_err:
                        print(f"❌ שגיאה בשליפת משתמש קיים {email}: {list_err}")

                if not user_id:
                    print(f"❌ נכשל ביצירת/איתור משתמש עבור {email}. מדלג.")
                    continue

                supabase.table("profiles").upsert({
                    "id": user_id,
                    "display_name": parent_name,
                    "role_badge": role_badge
                }).execute()

                group_role = "admin" if (idx == 1 and p_idx == 1) else "member"
                
                supabase.table("group_members").upsert({
                    "group_id": group_id,
                    "user_id": user_id,
                    "role": group_role,
                    "unit_key": kid_name,
                    "member_relation": relation
                }, on_conflict="group_id,user_id").execute()

                if idx == 1 and p_idx == 1:
                    first_parent_label = f"{parent_name} ({kid_name} • {relation})"

                created_count += 1
                print(f"  [{created_count}/{total_parents}] נוסף בהצלחה: {parent_name} -> יחידה: '{kid_name}' ({relation})")

        print("\n💳 יוצר בקשת גבייה לדוגמה לבדיקת איחוד התשלומים...")
        supabase.table("collections").insert({
            "group_id": group_id,
            "creator": first_parent_label or "ועד הורים",
            "title": "מתנת סוף שנה ויום המשפחה לצוות הגן",
            "amount": 60,
            "payment_link": "https://payboxapp.page.link/demo",
            "paid_users": [
                "נועם|עידן כהן (נועם • אבא)",
                "אלה|שירה לוי (אלה • אמא)",
                "יהלי|טל ברק (יהלי • אמא)"
            ]
        }).execute()

        print("\n🎉 ההדמיה הסתיימה בהצלחה מלאה!")
        print("=" * 55)
        print(f"🔑 קוד הצטרפות לקבוצה עם המשתמש האישי שלך: {invite_code}")
        print(f"👤 התחברות כהורה 1 של נועם (ועד): qa_kid1_p1@quietgroups.test")
        print(f"👩 התחברות כהורה 2 של נועם (אמא): qa_kid1_p2@quietgroups.test")
        print(f"🔐 סיסמה אחידה לכל משתמשי הבדיקה: TestUser123!")
        print("=" * 55)

    except Exception as e:
        print(f"\n❌ שגיאה ראשית במהלך הרצת הסימולציה:\n{e}")

if __name__ == "__main__":
    run_simulation()