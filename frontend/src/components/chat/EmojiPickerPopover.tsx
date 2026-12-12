import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Clock, Search, X } from 'lucide-react'

interface EmojiEntry {
  emoji: string
  keywords: string
}

interface EmojiCategory {
  id: string
  label: string
  icon: string
  items: EmojiEntry[]
}

const RECENT_STORAGE_KEY = 'promessages_recent_emojis'
const DEFAULT_RECENTS = ['😀', '😂', '❤️', '👍', '🎉', '🔥', '🙏', '😍', '🥰', '😎', '🤝', '✨', '😭', '💯', '🚀', '🧋']

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'faces',
    label: 'Cảm xúc & Khuôn mặt',
    icon: '😀',
    items: [
      { emoji: '😀', keywords: 'cuoi vui grin happy' },
      { emoji: '😃', keywords: 'cuoi tuoi smile happy' },
      { emoji: '😄', keywords: 'cuoi tit mat laugh joy' },
      { emoji: '😁', keywords: 'cuoi nhe rang grin' },
      { emoji: '😆', keywords: 'cuoi lon haha xd' },
      { emoji: '😅', keywords: 'cuoi ra mo hoi ngai sweat' },
      { emoji: '🤣', keywords: 'cuoi lan lon rofl haha' },
      { emoji: '😂', keywords: 'cuoi ra nuoc mat lol haha' },
      { emoji: '🙂', keywords: 'mim cuoi nhe slight smile' },
      { emoji: '🙃', keywords: 'mat nguoc upside down' },
      { emoji: '😉', keywords: 'nhay mat wink' },
      { emoji: '😊', keywords: 'cuoi hien e then blush' },
      { emoji: '😇', keywords: 'thien than ngoan angel' },
      { emoji: '🥰', keywords: 'yeu thuong tha tim love hearts' },
      { emoji: '😍', keywords: 'mat trai tim me man heart eyes' },
      { emoji: '🤩', keywords: 'mat ngoi sao hao hung star struck' },
      { emoji: '😘', keywords: 'hon gio kiss' },
      { emoji: '😗', keywords: 'chu moi kiss' },
      { emoji: '😚', keywords: 'thom ma kiss blush' },
      { emoji: '😋', keywords: 'ngon mieng lem yummy' },
      { emoji: '😛', keywords: 'le luoi tongue' },
      { emoji: '😜', keywords: 'le luoi nhay mat tinh nghich wink' },
      { emoji: '🤪', keywords: 'nhang nhit crazy zany' },
      { emoji: '😝', keywords: 'le luoi treu' },
      { emoji: '🤑', keywords: 'tien bac giau money' },
      { emoji: '🤗', keywords: 'om thuong hug' },
      { emoji: '🤭', keywords: 'che mieng cuoi oops giggle' },
      { emoji: '🤫', keywords: 'suyt bi mat im lang shh quiet' },
      { emoji: '🤔', keywords: 'suy nghi đắn đo think hmm' },
      { emoji: '🫡', keywords: 'chao nghiem tuan lenh salute' },
      { emoji: '🤐', keywords: 'khoa mieng zip mouth' },
      { emoji: '🤨', keywords: 'nghi ngo nhiu may eyebrow' },
      { emoji: '😐', keywords: 'binh thuong neutral' },
      { emoji: '😑', keywords: 'can loi chan expressionless' },
      { emoji: '😶', keywords: 'im lang no mouth' },
      { emoji: '😏', keywords: 'cuoi nua mieng smirk' },
      { emoji: '😒', keywords: 'chan ngan liếc unamused' },
      { emoji: '🙄', keywords: 'dao mat ngao ngan eye roll' },
      { emoji: '😬', keywords: 'ngai ngung grimace awkward' },
      { emoji: '😮‍💨', keywords: 'tho dai nhe nhom phew sigh' },
      { emoji: '😌', keywords: 'thu gian nhe nhom relieved' },
      { emoji: '😔', keywords: 'buon cui mat pensive sad' },
      { emoji: '😪', keywords: 'buon ngu sleepy' },
      { emoji: '🤤', keywords: 'chay nuoc mieng them drool' },
      { emoji: '😴', keywords: 'ngu say zzz sleep' },
      { emoji: '😷', keywords: 'khau trang om mask sick' },
      { emoji: '🤒', keywords: 'sot om thermometer fever' },
      { emoji: '🤕', keywords: 'bang dau dau bandage hurt' },
      { emoji: '🤢', keywords: 'buon non ghe nauseated' },
      { emoji: '🤮', keywords: 'oi mua vomit' },
      { emoji: '🤧', keywords: 'hat xi cam cum sneeze' },
      { emoji: '🥵', keywords: 'nong buc hot' },
      { emoji: '🥶', keywords: 'lanh cong dong bang cold freeze' },
      { emoji: '🥴', keywords: 'choang vang say woozy' },
      { emoji: '😵', keywords: 'hoa mat chong mat dizzy' },
      { emoji: '🤯', keywords: 'no tung dau bat ngo mind blown' },
      { emoji: '🥳', keywords: 'chuc mung sinh nhat tiec party celebrate' },
      { emoji: '😎', keywords: 'ngau deo kinh mat cool sunglasses' },
      { emoji: '🤓', keywords: 'ọt sách kinh can nerd geek' },
      { emoji: '🧐', keywords: 'soi xet monocle' },
      { emoji: '😕', keywords: 'boi roi confused' },
      { emoji: '😟', keywords: 'lo lang worried' },
      { emoji: '🙁', keywords: 'buon nhe frown sad' },
      { emoji: '😮', keywords: 'ngac nhien wow oh open mouth' },
      { emoji: '😯', keywords: 'bat ngo hushed' },
      { emoji: '😲', keywords: 'sung sot astonished shock' },
      { emoji: '😳', keywords: 'nguong do mat flushed shy' },
      { emoji: '🥺', keywords: 'nan ni thuong long mat long lanh pleading puppy' },
      { emoji: '😨', keywords: 'so hai fearful scared' },
      { emoji: '😰', keywords: 'lo so toat mo hoi anxious sweat' },
      { emoji: '😥', keywords: 'buon tho phao sad relieved' },
      { emoji: '😢', keywords: 'khoc buon roi nuoc mat cry tear sad' },
      { emoji: '😭', keywords: 'khoc to khoc hu hu sobbing crying' },
      { emoji: '😱', keywords: 'het len kinh hoang scream omg' },
      { emoji: '😖', keywords: 'kho so confounded' },
      { emoji: '😣', keywords: 'chiu dung persevering' },
      { emoji: '😞', keywords: 'that vong disappointed' },
      { emoji: '😓', keywords: 'met moi downcast sweat' },
      { emoji: '😩', keywords: 'met nhoai weary' },
      { emoji: '😫', keywords: 'kiet suc tired' },
      { emoji: '🥱', keywords: 'ngap ngu yawn' },
      { emoji: '😤', keywords: 'tuc gian phun khoi triumph hmph' },
      { emoji: '😡', keywords: 'gian du do mat angry rage mad' },
      { emoji: '😠', keywords: 'cau gian angry' },
      { emoji: '🤬', keywords: 'chui the tuc dien swearing cursing' },
      { emoji: '😈', keywords: 'ac quy tinh quai devil' },
      { emoji: '👻', keywords: 'con ma vui ghost boo' },
      { emoji: '💀', keywords: 'dau lau xiu skull dead' },
      { emoji: '🤡', keywords: 'chu he clown' },
      { emoji: '🤖', keywords: 'nguoi may ai robot' },
    ],
  },
  {
    id: 'gestures',
    label: 'Cử chỉ & Con người',
    icon: '👋',
    items: [
      { emoji: '👍', keywords: 'thich tot ok dong y like thumbs up' },
      { emoji: '👎', keywords: 'khong thich che dislike thumbs down' },
      { emoji: '👌', keywords: 'ok chuan tot okay' },
      { emoji: '✌️', keywords: 'chien thang hi peace victory' },
      { emoji: '🤞', keywords: 'cau may hy vong fingers crossed luck' },
      { emoji: '🤟', keywords: 'yeu ban love you' },
      { emoji: '🤘', keywords: 'rock cháy' },
      { emoji: '🤙', keywords: 'goi dien alo call me' },
      { emoji: '👋', keywords: 'vay tay xin chao tam biet wave hello bye' },
      { emoji: '🤚', keywords: 'gio tay stop raised back hand' },
      { emoji: '✋', keywords: 'ban tay dung lai high five hand' },
      { emoji: '🖖', keywords: 'vulcan chao' },
      { emoji: '👈', keywords: 'chi trai point left' },
      { emoji: '👉', keywords: 'chi phai point right' },
      { emoji: '👆', keywords: 'chi len point up' },
      { emoji: '👇', keywords: 'chi xuong point down' },
      { emoji: '☝️', keywords: 'mot y kien index up' },
      { emoji: '👏', keywords: 'vo tay khen clap bravo' },
      { emoji: '🙌', keywords: 'hoan ho tuyet voi hooray hands' },
      { emoji: '🫶', keywords: 'ban tay trai tim yeu heart hands love' },
      { emoji: '👐', keywords: 'mo tay open hands' },
      { emoji: '🤲', keywords: 'hai tay palms up' },
      { emoji: '🤝', keywords: 'bat tay hop tac chot deal handshake' },
      { emoji: '🙏', keywords: 'cam on xin loi cau nguyen thank please pray' },
      { emoji: '✍️', keywords: 'viet ghi chep writing' },
      { emoji: '💪', keywords: 'co bap manh me co len strong muscle fighting' },
      { emoji: '🧠', keywords: 'bo nao thong minh brain smart' },
      { emoji: '👀', keywords: 'doi mat hong xem eyes look' },
      { emoji: '🫂', keywords: 'om an ui people hugging' },
      { emoji: '🙇', keywords: 'cui dau cam on xin loi bow' },
      { emoji: '🤷', keywords: 'nhun vai khong biet shrug' },
      { emoji: '🤦', keywords: 'om mat bat luc facepalm' },
    ],
  },
  {
    id: 'hearts',
    label: 'Trái tim & Biểu tượng',
    icon: '❤️',
    items: [
      { emoji: '❤️', keywords: 'trai tim do yeu red heart love' },
      { emoji: '🧡', keywords: 'tim cam orange heart' },
      { emoji: '💛', keywords: 'tim vang yellow heart' },
      { emoji: '💚', keywords: 'tim xanh la green heart' },
      { emoji: '💙', keywords: 'tim xanh duong blue heart' },
      { emoji: '💜', keywords: 'tim tim purple heart' },
      { emoji: '🖤', keywords: 'tim den black heart' },
      { emoji: '🤍', keywords: 'tim trang white heart' },
      { emoji: '🩷', keywords: 'tim hong pink heart' },
      { emoji: '💔', keywords: 'tim tan vo that tinh broken heart' },
      { emoji: '❤️‍🔥', keywords: 'tim ruc lua dam me heart on fire' },
      { emoji: '❣️', keywords: 'cham than tim heart exclamation' },
      { emoji: '💕', keywords: 'hai trai tim two hearts' },
      { emoji: '💞', keywords: 'tim xoay revolving hearts' },
      { emoji: '💓', keywords: 'tim dap beating heart' },
      { emoji: '💗', keywords: 'tim lon dan growing heart' },
      { emoji: '💖', keywords: 'tim lap lanh sparkling heart' },
      { emoji: '💘', keywords: 'mui ten tinh yeu cupid' },
      { emoji: '💝', keywords: 'hop qua trai tim ribbon heart' },
      { emoji: '💯', keywords: '100 diem tuyet doi chuan hundred' },
      { emoji: '🔥', keywords: 'lua chay hot dinh fire lit' },
      { emoji: '✨', keywords: 'lap lanh dep sparkles magic' },
      { emoji: '🌟', keywords: 'ngoi sao toa sang glowing star' },
      { emoji: '⭐', keywords: 'ngoi sao vang star' },
      { emoji: '💫', keywords: 'sao bang dizzy star' },
      { emoji: '💥', keywords: 'bung no boom collision' },
      { emoji: '🎉', keywords: 'phao giay chuc mung party tada celebrate' },
      { emoji: '🎊', keywords: 'qua cau hoa giay confetti' },
      { emoji: '🎈', keywords: 'bong bay sinh nhat balloon' },
      { emoji: '🎁', keywords: 'hop qua tang gift present' },
      { emoji: '🏆', keywords: 'cup vo dich chien thang trophy winner' },
      { emoji: '🥇', keywords: 'huy chuong vang hang nhat gold medal' },
      { emoji: '🎯', keywords: 'muc tieu trung dich target bullseye' },
      { emoji: '✅', keywords: 'tich xanh hoan thanh dung xong check done' },
      { emoji: '❌', keywords: 'dau x sai huy cross cancel no' },
      { emoji: '⚠️', keywords: 'canh bao chu y warning alert' },
      { emoji: '❓', keywords: 'dau hoi thac mac question' },
      { emoji: '❗', keywords: 'quan trong chu y exclamation' },
      { emoji: '💬', keywords: 'bong bong tin nhan chat speech' },
      { emoji: '💤', keywords: 'ngu ngon zzz' },
    ],
  },
  {
    id: 'nature',
    label: 'Thú cưng & Thiên nhiên',
    icon: '🐱',
    items: [
      { emoji: '🐶', keywords: 'cun con cho dog puppy' },
      { emoji: '🐱', keywords: 'meo con cat kitty' },
      { emoji: '🐭', keywords: 'chuot mouse' },
      { emoji: '🐹', keywords: 'chuot hamster' },
      { emoji: '🐰', keywords: 'tho trang rabbit bunny' },
      { emoji: '🦊', keywords: 'cao fox' },
      { emoji: '🐻', keywords: 'gau bear' },
      { emoji: '🐼', keywords: 'gau truc panda' },
      { emoji: '🐨', keywords: 'gau tui koala' },
      { emoji: '🐯', keywords: 'ho cop tiger' },
      { emoji: '🦁', keywords: 'su tu lion' },
      { emoji: '🐮', keywords: 'bo sua cow' },
      { emoji: '🐷', keywords: 'heo lon pig' },
      { emoji: '🐸', keywords: 'ech xanh frog' },
      { emoji: '🐵', keywords: 'khi con monkey' },
      { emoji: '🐔', keywords: 'ga chicken' },
      { emoji: '🐧', keywords: 'chim canh cut penguin' },
      { emoji: '🐤', keywords: 'ga con vang chick' },
      { emoji: '🦄', keywords: 'ky lan unicorn' },
      { emoji: '🐝', keywords: 'ong cham chi bee' },
      { emoji: '🦋', keywords: 'buom xinh butterfly' },
      { emoji: '🐢', keywords: 'rua cham turtle' },
      { emoji: '🐙', keywords: 'bach tuoc octopus' },
      { emoji: '🐬', keywords: 'ca heo dolphin' },
      { emoji: '🌸', keywords: 'hoa anh dao hong cherry blossom flower' },
      { emoji: '🌹', keywords: 'hoa hong do rose flower' },
      { emoji: '🌺', keywords: 'hoa dam but hibiscus' },
      { emoji: '🌻', keywords: 'hoa huong duong mặt trời sunflower' },
      { emoji: '🌷', keywords: 'hoa tulip' },
      { emoji: '🍀', keywords: 'co bon la may man four leaf clover luck' },
      { emoji: '🌱', keywords: 'mam cay phat trien seedling plant' },
      { emoji: '☀️', keywords: 'mat troi nang dep sun sunny' },
      { emoji: '🌙', keywords: 'mat trang buoi toi moon night' },
      { emoji: '🌈', keywords: 'cau vong rainbow' },
      { emoji: '⛈️', keywords: 'mua bao sam set storm rain' },
      { emoji: '❄️', keywords: 'bong tuyet lanh snow' },
      { emoji: '⚡', keywords: 'tia chop nhanh set lightning zap' },
      { emoji: '🌊', keywords: 'song bien wave sea' },
    ],
  },
  {
    id: 'food',
    label: 'Đồ ăn & Thức uống',
    icon: '🍕',
    items: [
      { emoji: '☕', keywords: 'ca phe tra nong sang coffee tea' },
      { emoji: '🧋', keywords: 'tra sua tran chau bubble milk tea boba' },
      { emoji: '🍵', keywords: 'tra xanh matcha tea' },
      { emoji: '🧃', keywords: 'hop nuoc trai cay juice' },
      { emoji: '🍺', keywords: 'ly bia nhau beer' },
      { emoji: '🍻', keywords: 'cung ly bia cheers beers' },
      { emoji: '🥂', keywords: 'cung ly ruou chuc mung clinking glasses' },
      { emoji: '🍕', keywords: 'banh pizza' },
      { emoji: '🍔', keywords: 'banh burger hamburger' },
      { emoji: '🍟', keywords: 'khoai tay chien fries' },
      { emoji: '🌭', keywords: 'xuc xich hotdog' },
      { emoji: '🥪', keywords: 'banh mi sandwich' },
      { emoji: '🍜', keywords: 'pho bun mi to nong noodles ramen' },
      { emoji: '🍝', keywords: 'mi y pasta spaghetti' },
      { emoji: '🍣', keywords: 'sushi nhat' },
      { emoji: '🍱', keywords: 'com hop bento' },
      { emoji: '🍗', keywords: 'dui ga ran chicken' },
      { emoji: '🥗', keywords: 'rau tron salad' },
      { emoji: '🎂', keywords: 'banh kem sinh nhat birthday cake' },
      { emoji: '🍰', keywords: 'banh ngot shortcake' },
      { emoji: '🧁', keywords: 'banh cupcake' },
      { emoji: '🍩', keywords: 'banh vong donut' },
      { emoji: '🍪', keywords: 'banh quy cookie' },
      { emoji: '🍫', keywords: 'keo socola chocolate' },
      { emoji: '🍦', keywords: 'kem oc que ice cream' },
      { emoji: '🍎', keywords: 'qua tao do apple' },
      { emoji: '🍉', keywords: 'dua hau watermelon' },
      { emoji: '🍓', keywords: 'dau tay strawberry' },
      { emoji: '🍑', keywords: 'qua dao peach' },
      { emoji: '🥭', keywords: 'qua xoai mango' },
      { emoji: '🥑', keywords: 'qua bo avocado' },
    ],
  },
  {
    id: 'objects',
    label: 'Công việc & Hoạt động',
    icon: '💼',
    items: [
      { emoji: '💻', keywords: 'may tinh laptop code dev work' },
      { emoji: '🖥️', keywords: 'man hinh pc desktop' },
      { emoji: '📱', keywords: 'dien thoai di dong phone mobile' },
      { emoji: '☎️', keywords: 'dien thoai ban telephone call' },
      { emoji: '🎧', keywords: 'tai nghe nhac hop headphones' },
      { emoji: '🎤', keywords: 'micro hat thu am mic' },
      { emoji: '📸', keywords: 'may anh chup hinh camera photo' },
      { emoji: '🎥', keywords: 'may quay video movie' },
      { emoji: '⏰', keywords: 'dong ho bao thuc gio hen alarm clock time' },
      { emoji: '📅', keywords: 'lich hop deadline calendar schedule' },
      { emoji: '📝', keywords: 'ghi chu viet tai lieu memo note' },
      { emoji: '📌', keywords: 'ghim quan trong pushpin pin' },
      { emoji: '📎', keywords: 'kep giay dinh kem paperclip' },
      { emoji: '📁', keywords: 'thu muc ho so folder' },
      { emoji: '📊', keywords: 'bieu do bao cao thong ke chart report' },
      { emoji: '📈', keywords: 'tang truong len chart up' },
      { emoji: '🔍', keywords: 'kinh lup tim kiem test bug search' },
      { emoji: '🐛', keywords: 'con bo loi phan mem bug tester' },
      { emoji: '🛠️', keywords: 'sua chua cong cu tools fix' },
      { emoji: '⚙️', keywords: 'banh rang cai dat gear settings' },
      { emoji: '💡', keywords: 'bong den y tuong sang kien idea bulb' },
      { emoji: '🔒', keywords: 'o khoa bao mat lock secure' },
      { emoji: '🔑', keywords: 'chia khoa key' },
      { emoji: '📚', keywords: 'sach vo hoc tap books study' },
      { emoji: '🎓', keywords: 'tot nghiep sinh vien graduation' },
      { emoji: '💼', keywords: 'cap tap cong viec di lam briefcase work' },
      { emoji: '💰', keywords: 'tui tien luong money bag' },
      { emoji: '🚀', keywords: 'ten lua deploy tang toc rocket launch' },
      { emoji: '✈️', keywords: 'may bay du lich airplane travel' },
      { emoji: '🏠', keywords: 'ngoi nha ve nha home house' },
      { emoji: '🎮', keywords: 'choi game tay cam gaming' },
      { emoji: '🎵', keywords: 'am nhac bai hat music note' },
      { emoji: '⚽', keywords: 'bong da the thao soccer football' },
      { emoji: '🏀', keywords: 'bong ro basketball' },
    ],
  },
]

function loadRecentEmojis(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY)
    if (!raw) return DEFAULT_RECENTS
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.slice(0, 16)
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_RECENTS
}

function saveRecentEmoji(emoji: string): string[] {
  const current = loadRecentEmojis()
  const updated = [emoji, ...current.filter((item) => item !== emoji)].slice(0, 16)
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(updated))
  } catch {
    // ignore storage errors
  }
  return updated
}

interface EmojiPickerPopoverProps {
  onSelectEmoji: (emoji: string) => void
  onClose: () => void
  align?: 'right' | 'left'
}

export const EmojiPickerPopover: React.FC<EmojiPickerPopoverProps> = ({
  onSelectEmoji,
  onClose,
  align = 'right',
}) => {
  const [activeTab, setActiveTab] = useState<string>('faces')
  const [searchQuery, setSearchQuery] = useState('')
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis())
  const containerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const targetEl = event.target as HTMLElement | null
      if (targetEl?.closest?.('[data-emoji-toggle="true"]')) {
        return
      }
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onClose()
      }
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [onClose])

  const normalizedSearch = searchQuery.trim().toLowerCase()

  const filteredItems = useMemo(() => {
    if (!normalizedSearch) return null
    const seen = new Set<string>()
    const results: string[] = []
    for (const cat of EMOJI_CATEGORIES) {
      for (const item of cat.items) {
        if (
          !seen.has(item.emoji) &&
          (item.keywords.includes(normalizedSearch) || item.emoji.includes(normalizedSearch))
        ) {
          seen.add(item.emoji)
          results.push(item.emoji)
        }
      }
    }
    return results
  }, [normalizedSearch])

  const handlePick = (emoji: string) => {
    setRecentEmojis(saveRecentEmoji(emoji))
    onSelectEmoji(emoji)
  }

  const currentCategory = EMOJI_CATEGORIES.find((c) => c.id === activeTab) || EMOJI_CATEGORIES[0]

  return (
    <div
      ref={containerRef}
      onMouseDown={(e) => {
        // Giữ nguyên focus của ô nhập chat khi người dùng bấm chọn icon (trừ khi bấm vào ô tìm kiếm icon)
        if (e.target !== searchInputRef.current) {
          e.preventDefault()
        }
      }}
      className={`absolute bottom-full mb-2.5 ${
        align === 'right' ? 'right-0' : 'left-0'
      } z-50 w-76 sm:w-84 rounded-2xl bg-[#252528] border border-[#3e3e46] shadow-2xl overflow-hidden select-none text-white`}
      role="dialog"
      aria-label="Bảng chọn biểu tượng cảm xúc"
    >
      {/* Thanh tìm kiếm icon */}
      <div className="p-2.5 border-b border-[#35353d] flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            size={14}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm biểu cảm (cười, tim, lửa, cafe...)"
            className="w-full rounded-lg bg-[#18181b] border border-[#383842] py-1.5 pl-8 pr-7 text-xs text-white placeholder-gray-500 focus:border-[#5B5FC7] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              title="Xóa tìm kiếm"
            >
              <X size={13} />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-7 w-7 rounded-lg text-gray-400 hover:text-white hover:bg-[#35353d] flex items-center justify-center shrink-0 transition-colors"
          title="Đóng bảng biểu cảm"
        >
          <X size={15} />
        </button>
      </div>

      {/* Hàng phân loại danh mục icon */}
      {!normalizedSearch && (
        <div className="px-2 py-1.5 bg-[#1e1e22] border-b border-[#35353d] flex items-center justify-between gap-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('recent')}
            title="Dùng gần đây"
            className={`h-8 flex-1 rounded-lg flex items-center justify-center text-sm transition-colors ${
              activeTab === 'recent'
                ? 'bg-[#5B5FC7]/30 text-[#a5a9ff] ring-1 ring-[#5B5FC7]/60'
                : 'text-gray-400 hover:bg-[#2f2f36] hover:text-white'
            }`}
          >
            <Clock size={15} />
          </button>
          {EMOJI_CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setActiveTab(category.id)}
              title={category.label}
              className={`h-8 flex-1 rounded-lg flex items-center justify-center text-base transition-colors ${
                activeTab === category.id
                  ? 'bg-[#5B5FC7]/30 ring-1 ring-[#5B5FC7]/60'
                  : 'hover:bg-[#2f2f36] opacity-80 hover:opacity-100'
              }`}
            >
              {category.icon}
            </button>
          ))}
        </div>
      )}

      {/* Lưới hiển thị các biểu tượng */}
      <div className="p-2.5 max-h-64 overflow-y-auto">
        {normalizedSearch ? (
          <>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-2 px-1">
              Kết quả tìm kiếm ({filteredItems?.length || 0})
            </p>
            {filteredItems && filteredItems.length > 0 ? (
              <div className="grid grid-cols-8 gap-1">
                {filteredItems.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handlePick(emoji)}
                    className="h-9 w-9 rounded-lg hover:bg-[#383842] active:scale-90 flex items-center justify-center text-xl transition-transform"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            ) : (
              <p className="py-8 text-center text-xs text-gray-400">
                Không tìm thấy biểu cảm phù hợp
              </p>
            )}
          </>
        ) : activeTab === 'recent' ? (
          <>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-2 px-1">
              Dùng gần đây
            </p>
            <div className="grid grid-cols-8 gap-1">
              {recentEmojis.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handlePick(emoji)}
                  className="h-9 w-9 rounded-lg hover:bg-[#383842] active:scale-90 flex items-center justify-center text-xl transition-transform"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-2 px-1">
              {currentCategory.label}
            </p>
            <div className="grid grid-cols-8 gap-1">
              {currentCategory.items.map((item) => (
                <button
                  key={item.emoji}
                  type="button"
                  onClick={() => handlePick(item.emoji)}
                  className="h-9 w-9 rounded-lg hover:bg-[#383842] active:scale-90 flex items-center justify-center text-xl transition-transform"
                >
                  {item.emoji}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
