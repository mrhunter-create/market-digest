// Nguồn tin — tất cả đều free, không cần khoá API.
// weight: độ tin cậy/tầm quan trọng của nguồn, cộng thẳng vào điểm bài viết.
export const FEEDS = [
  // Nguồn gốc (cơ quan nhà nước) — trọng số cao nhất, tin ở đây gần như luôn đáng đăng.
  { id: "fed",        name: "Federal Reserve", weight: 14, url: "https://www.federalreserve.gov/feeds/press_all.xml" },
  { id: "fed-speech", name: "Fed (phát biểu)", weight: 12, url: "https://www.federalreserve.gov/feeds/speeches.xml" },
  { id: "sec",        name: "SEC",             weight: 9,  url: "https://www.sec.gov/news/pressreleases.rss" },

  // Hãng tin lớn
  { id: "cnbc-top",   name: "CNBC",            weight: 4,  url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114" },
  { id: "cnbc-mkt",   name: "CNBC Markets",    weight: 4,  url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664" },
  { id: "cnbc-econ",  name: "CNBC Economy",    weight: 5,  url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258" },
  { id: "cnbc-earn",  name: "CNBC Earnings",   weight: 4,  url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839135" },
  { id: "cnbc-inv",   name: "CNBC Investing",  weight: 3,  url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=15839069" },
  { id: "cnbc-tech",  name: "CNBC Tech",       weight: 3,  url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910" },
  { id: "cnbc-biz",   name: "CNBC Business",   weight: 3,  url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10001147" },
  { id: "cnbc-pol",   name: "CNBC Politics",   weight: 2,  url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000113" },
  { id: "mw-top",     name: "MarketWatch",     weight: 4,  url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" },
  { id: "mw-rt",      name: "MarketWatch RT",  weight: 3,  url: "https://feeds.content.dowjones.io/public/rss/mw_realtimeheadlines" },
  // Thêm nguồn TRỰC TIẾP để bớt lệ thuộc Google News. Đo được: 50% tin đăng đang đi qua
  // news.google.com, nên Google chặn truy cập tự động là mất nửa bản tin. WSJ thay hẳn
  // đường vòng gn-wsj (61 + 85 bài, phần lớn trong 36 giờ); BBC và 經濟日報 nằm trên máy
  // chủ hoàn toàn khác. Reuters, Bloomberg, FT, Treasury thì KHÔNG có đường trực tiếp nào
  // còn sống (đã thử: 404, hoặc FT chỉ trả 1 bài), nên vẫn phải đi vòng.
  { id: "wsj-mkt",  name: "WSJ Markets",     weight: 5, url: "https://feeds.content.dowjones.io/public/rss/RSSMarketsMain" },
  { id: "wsj-biz",  name: "WSJ Business",    weight: 4, url: "https://feeds.content.dowjones.io/public/rss/WSJcomUSBusiness" },
  { id: "bbc-biz",  name: "BBC Business",    weight: 3, url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
  { id: "udn-top",  name: "經濟日報 要聞",      weight: 4, url: "https://money.udn.com/rssfeed/news/1001/5589?ch=money" },
  { id: "udn-intl", name: "經濟日報 國際股市",   weight: 4, url: "https://money.udn.com/rssfeed/news/1001/5590?ch=money" },
  { id: "yahoo",      name: "Yahoo Finance",   weight: 2,  url: "https://finance.yahoo.com/news/rssindex" },
  { id: "investing",  name: "Investing.com",   weight: 2,  url: "https://www.investing.com/rss/news_25.rss" },
  { id: "nasdaq",     name: "Nasdaq",          weight: 3,  url: "https://www.nasdaq.com/feed/rssoutbound?category=Markets" },
  { id: "bi",         name: "Business Insider",weight: 2,  url: "https://markets.businessinsider.com/rss/news" },
  { id: "sa",         name: "Seeking Alpha",   weight: 3,  url: "https://seekingalpha.com/market_currents.xml" },

  // Các báo không còn RSS công khai -> đi vòng qua Google News
  { id: "gn-reuters", name: "Reuters",         weight: 5,  url: "https://news.google.com/rss/search?q=when:1d+site:reuters.com+(%22Wall+Street%22+OR+%22Federal+Reserve%22+OR+inflation+OR+tariffs+OR+earnings+OR+stocks+OR+treasury)&hl=en-US&gl=US&ceid=US:en" },
  { id: "gn-bberg",   name: "Bloomberg",       weight: 5,  url: "https://news.google.com/rss/search?q=when:1d+site:bloomberg.com&hl=en-US&gl=US&ceid=US:en" },
  { id: "gn-ft",      name: "Financial Times", weight: 5,  url: "https://news.google.com/rss/search?q=when:1d+site:ft.com&hl=en-US&gl=US&ceid=US:en" },
  { id: "gn-barrons", name: "Barron's",        weight: 4,  url: "https://news.google.com/rss/search?q=when:1d+site:barrons.com&hl=en-US&gl=US&ceid=US:en" },
  { id: "gn-treas",   name: "US Treasury",     weight: 8,  url: "https://news.google.com/rss/search?q=when:1d+site:home.treasury.gov&hl=en-US&gl=US&ceid=US:en" },

  // --- Nguồn tiếng Trung phồn thể (Đài Loan) -----------------------------------
  // Người đọc ở Đài Bắc đọc chữ Hán tốt hơn tiếng Anh, và tin sẵn tiếng Trung thì
  // không phải qua máy dịch — vừa đúng chữ hơn, vừa đỡ token LLM (hạn mức ngày của
  // Groq đang là nút thắt). Chỉ lấy phồn thể; nguồn giản thể (PANews) bỏ qua theo ý
  // người dùng. BlockBeats và 富途牛牛 không dùng được: BlockBeats chặn truy cập tự
  // động (403 / tên miền API đã chết), moomoo không mở RSS công khai.
  { id: "cnyes-wd",   name: "鉅亨網 國際股市", weight: 6, url: "https://news.cnyes.com/rss/v1/news/category/wd_stock" },
  { id: "cnyes-top",  name: "鉅亨網 頭條",     weight: 5, url: "https://news.cnyes.com/rss/v1/news/category/headline" },
  { id: "cna-fin",    name: "中央社 財經",     weight: 5, url: "https://feeds.feedburner.com/rsscna/finance" },
  { id: "gn-us",      name: "美股 (Google News)",   weight: 4, url: "https://news.google.com/rss/search?q=%E7%BE%8E%E8%82%A1&hl=zh-TW&gl=TW&ceid=TW:zh-Hant" },
  { id: "gn-fed",     name: "聯準會 (Google News)", weight: 5, url: "https://news.google.com/rss/search?q=%E8%81%AF%E6%BA%96%E6%9C%83&hl=zh-TW&gl=TW&ceid=TW:zh-Hant" },
  { id: "gn-btc",     name: "比特幣 (Google News)", weight: 4, url: "https://news.google.com/rss/search?q=%E6%AF%94%E7%89%B9%E5%B9%A3&hl=zh-TW&gl=TW&ceid=TW:zh-Hant" },
  // TVBS không có RSS riêng (trang không khai báo feed nào), nên đi vòng qua Google News
  // lọc theo site. Lọc "美股" cho tin thị trường Mỹ; lọc "財經" ra toàn ETF nội địa Đài Loan.
  { id: "gn-tvbs",    name: "TVBS 美股",           weight: 4, url: "https://news.google.com/rss/search?q=site:news.tvbs.com.tw+%E7%BE%8E%E8%82%A1&hl=zh-TW&gl=TW&ceid=TW:zh-Hant" },
  { id: "gn-chip",    name: "半導體 (Google News)", weight: 4, url: "https://news.google.com/rss/search?q=%E5%8D%8A%E5%B0%8E%E9%AB%94+%E8%BC%9D%E9%81%94&hl=zh-TW&gl=TW&ceid=TW:zh-Hant" },
];

// group quyết định mã nằm ở khối nào trên trang.
export const TICKERS = [
  // Dải chính trên đầu trang
  { g: "core",   cnbc: ".SPX",    yahoo: "^GSPC",    label: "S&P 500",       kind: "index" },
  { g: "core",   cnbc: ".IXIC",   yahoo: "^IXIC",    label: "Nasdaq",        kind: "index" },
  { g: "core",   cnbc: ".DJI",    yahoo: "^DJI",     label: "Dow Jones",     kind: "index" },
  { g: "core",   cnbc: ".RUT",    yahoo: "^RUT",     label: "Russell 2000",  kind: "index" },
  { g: "core",   cnbc: ".VIX",    yahoo: "^VIX",     label: "VIX",           kind: "level" },
  { g: "core",   cnbc: "US10Y",   yahoo: "^TNX",     label: "Lợi suất 10 năm", kind: "yield" },
  { g: "core",   cnbc: ".DXY",    yahoo: "DX-Y.NYB", label: "Chỉ số USD",    kind: "level" },
  { g: "core",   cnbc: "@CL.1",   yahoo: "CL=F",     label: "Dầu WTI",       kind: "usd" },
  { g: "core",   cnbc: "@GC.1",   yahoo: "GC=F",     label: "Vàng",          kind: "usd" },
  { g: "core",   cnbc: "BTC.CM=", yahoo: "BTC-USD",  label: "Bitcoin",       kind: "usd" },

  // Hợp đồng tương lai: lúc 9h sáng Đài Bắc, đây là thứ cho biết Mỹ có thể mở cửa thế nào tối nay.
  { g: "fut",    cnbc: "@SP.1",   yahoo: "ES=F",     label: "S&P 500 tương lai",  kind: "index" },
  { g: "fut",    cnbc: "@ND.1",   yahoo: "NQ=F",     label: "Nasdaq 100 tương lai", kind: "index" },
  { g: "fut",    cnbc: "@DJ.1",   yahoo: "YM=F",     label: "Dow tương lai",      kind: "index" },
  { g: "fut",    cnbc: "@VX.1",   yahoo: "VX=F",     label: "VIX tương lai",      kind: "level" },

  { g: "rates",  cnbc: "US2Y",    yahoo: "^IRX",     label: "Lợi suất 2 năm",  kind: "yield" },
  { g: "rates",  cnbc: "US30Y",   yahoo: "^TYX",     label: "Lợi suất 30 năm", kind: "yield" },

  { g: "mega",   cnbc: "NVDA",    yahoo: "NVDA",     label: "Nvidia",        kind: "usd" },
  { g: "mega",   cnbc: "AAPL",    yahoo: "AAPL",     label: "Apple",         kind: "usd" },
  { g: "mega",   cnbc: "MSFT",    yahoo: "MSFT",     label: "Microsoft",     kind: "usd" },
  { g: "mega",   cnbc: "GOOGL",   yahoo: "GOOGL",    label: "Alphabet",      kind: "usd" },
  { g: "mega",   cnbc: "AMZN",    yahoo: "AMZN",     label: "Amazon",        kind: "usd" },
  { g: "mega",   cnbc: "META",    yahoo: "META",     label: "Meta",          kind: "usd" },
  { g: "mega",   cnbc: "TSLA",    yahoo: "TSLA",     label: "Tesla",         kind: "usd" },
  { g: "mega",   cnbc: "AVGO",    yahoo: "AVGO",     label: "Broadcom",      kind: "usd" },

  { g: "sector", cnbc: "XLK",     yahoo: "XLK",      label: "Công nghệ",     kind: "usd" },
  { g: "sector", cnbc: "XLF",     yahoo: "XLF",      label: "Tài chính",     kind: "usd" },
  { g: "sector", cnbc: "XLE",     yahoo: "XLE",      label: "Năng lượng",    kind: "usd" },
  { g: "sector", cnbc: "XLV",     yahoo: "XLV",      label: "Y tế",          kind: "usd" },
  { g: "sector", cnbc: "XLY",     yahoo: "XLY",      label: "Tiêu dùng",     kind: "usd" },
  { g: "sector", cnbc: "XLI",     yahoo: "XLI",      label: "Công nghiệp",   kind: "usd" },

  { g: "world",  cnbc: ".N225",   yahoo: "^N225",    label: "Nikkei 225",    kind: "index" },
  { g: "world",  cnbc: ".HSI",    yahoo: "^HSI",     label: "Hang Seng",     kind: "index" },
  { g: "world",  cnbc: ".TWII",   yahoo: "^TWII",    label: "Đài Loan",      kind: "index" },
  { g: "world",  cnbc: ".KS11",   yahoo: "^KS11",    label: "KOSPI",         kind: "index" },
  { g: "world",  cnbc: ".GDAXI",  yahoo: "^GDAXI",   label: "DAX",           kind: "index" },
  { g: "world",  cnbc: ".FTSE",   yahoo: "^FTSE",    label: "FTSE 100",      kind: "index" },

  // Nhóm tín hiệu: dùng để TÍNH các chênh lệch bên dưới, không hiện thành bảng riêng.
  { g: "signal", cnbc: "HYG",     yahoo: "HYG",      label: "Trái phiếu lợi suất cao", kind: "usd" },
  { g: "signal", cnbc: "LQD",     yahoo: "LQD",      label: "Trái phiếu hạng đầu tư",  kind: "usd" },
  { g: "signal", cnbc: "TLT",     yahoo: "TLT",      label: "Kho bạc dài hạn",         kind: "usd" },
  { g: "signal", cnbc: "SOXX",    yahoo: "SOXX",     label: "Bán dẫn",                 kind: "usd" },
  { g: "signal", cnbc: "XLU",     yahoo: "XLU",      label: "Điện nước",               kind: "usd" },
  { g: "signal", cnbc: "XLP",     yahoo: "XLP",      label: "Tiêu dùng thiết yếu",     kind: "usd" },
  { g: "signal", cnbc: "IWM",     yahoo: "IWM",      label: "Cổ phiếu nhỏ",            kind: "usd" },
  { g: "signal", cnbc: "FXI",     yahoo: "FXI",      label: "Trung Quốc",              kind: "usd" },
  { g: "signal", cnbc: ".VIX9D",  yahoo: "^VIX9D",   label: "VIX 9 ngày",              kind: "level" },

  { g: "commod", cnbc: "ETH.CM=", yahoo: "ETH-USD",  label: "Ether",         kind: "usd" },
  { g: "commod", cnbc: "@NG.1",   yahoo: "NG=F",     label: "Khí đốt",       kind: "usd" },
  { g: "commod", cnbc: "@HG.1",   yahoo: "HG=F",     label: "Đồng",          kind: "usd" },
];

// Tiêu đề các khối số liệu phụ, hiển thị theo đúng thứ tự này.
export const TICKER_GROUPS = [
  { id: "fut",    label: "Hợp đồng tương lai",   sortByChange: false },
  { id: "mega",   label: "Cổ phiếu vốn hoá lớn", sortByChange: true },
  { id: "sector", label: "Nhóm ngành",           sortByChange: true },
  { id: "world",  label: "Thị trường thế giới",  sortByChange: false },
  { id: "rates",  label: "Lợi suất & hàng hoá khác", sortByChange: false, merge: ["commod"] },
];

// Từ khoá chấm điểm mức ảnh hưởng tới thị trường Mỹ.
export const KEYWORDS = [
  // Từ khoá tiếng Trung phồn thể, cùng thang điểm với tiếng Anh. Thiếu khối này thì tin
  // tiếng Trung vào được rổ nhưng gần như không bao giờ được chọn: phép thử cho thấy
  // 332/865 cụm có chữ Hán mà chỉ 2/28 tin được đăng.
  [12, ["聯準會", "聯邦準備", "美聯儲", "利率決議", "降息", "升息", "鮑爾", "基點", "貨幣政策", "縮表"]],
  [10, ["消費者物價", "通膨", "通脹", "核心PCE", "非農", "就業報告", "失業率", "生產者物價", "零售銷售"]],
  [9,  ["關稅", "貿易戰", "政府關門", "債務上限", "信用評等", "衰退", "殖利率曲線", "公債殖利率", "出口管制", "制裁"]],
  [7,  ["財報", "財測", "上修財測", "下修財測", "獲利預警", "營收", "季報", "法說會"]],
  [6,  ["輝達", "蘋果", "微軟", "亞馬遜", "特斯拉", "台積電", "博通", "半導體", "晶片", "人工智慧", "資料中心", "記憶體"]],
  [6,  ["油價", "原油", "減產", "供應鏈", "中東", "地緣政治", "黃金", "比特幣", "加密貨幣", "以太坊"]],
  [4,  ["美股", "聯邦基金", "央行", "債券殖利率", "鷹派", "鴿派", "十年期"]],
  [3,  ["標普", "納斯達克", "道瓊", "費半", "華爾街", "拋售", "反彈", "美元指數", "期貨", "投資人"]],
  [12, ["fomc", "federal reserve", "interest rate decision", "rate cut", "rate hike", "jerome powell", "basis point", "fed chair", "fed official", "monetary policy"]],
  [10, ["cpi", "inflation data", "core pce", "pce price", "nonfarm payroll", "jobs report", "unemployment rate", "gdp report", "ppi"]],
  [9,  ["tariff", "trade war", "government shutdown", "debt ceiling", "credit rating", "recession", "yield curve", "treasury yield"]],
  [7,  ["earnings beat", "earnings miss", "cuts guidance", "raises guidance", "profit warning", "revenue forecast", "quarterly results"]],
  [6,  ["nvidia", "apple", "microsoft", "amazon", "tesla", "meta platforms", "alphabet", "broadcom", "semiconductor", "ai chip", "openai"]],
  // Anthropic (mã ANT) vốn hoá 2 nghìn tỷ, vừa vào Nasdaq-100, nhưng tên nó chỉ nằm ở
  // bảng CHUYÊN MỤC chứ không có trong bảng CHẤM ĐIỂM này — nên mọi tin về nó chỉ được
  // 5-12 điểm và gần như không bao giờ được đăng: đo được 1/34 cụm. Báo tiếng Trung
  // viết tên Latinh nên từ khoá này khớp được cả hai thứ tiếng.
  [6,  ["anthropic", "claude", "deepmind", "mistral ai", "perplexity ai", "nasdaq-100", "nasdaq 100"]],
  [6,  ["opec", "oil price", "crude", "oil output", "output cut", "sanction", "export control", "stimulus", "bank failure", "credit market", "middle east", "supply chain"]],
  [4,  ["fed", "powell", "central bank", "bond yield", "10-year", "hawkish", "dovish"]],
  [3,  ["s&p 500", "nasdaq", "dow jones", "wall street", "stock market", "stocks", "selloff", "rally", "bond market", "dollar index", "gold price", "investor", "futures", "bonds", "yields", "equities", "index fund"]],
];

export const CATEGORIES = [
  { id: "fed",     label: "Fed & Vĩ mô",           match: ["聯準會","美聯儲","降息","升息","鮑爾","通膨","通脹","非農","失業率","利率決議","公債殖利率","fomc","federal reserve","powell","rate cut","rate hike","cpi","inflation","pce","payroll","jobs report","unemployment","gdp","ppi","treasury yield","yield curve","recession","basis point","fed","fomc minutes","rate decision"] },
  { id: "policy",  label: "Chính sách & Địa chính trị", match: ["關稅","貿易戰","制裁","出口管制","白宮","國會","反壟斷","地緣政治","tariff","trade war","shutdown","debt ceiling","sanction","white house","congress","regulation","antitrust","election","war","middle east","ukraine","taiwan"] },
  { id: "earnings",label: "Doanh nghiệp & Earnings", match: ["財報","財測","營收","獲利","併購","股利","庫藏股","earnings","guidance","results","revenue","profit","ipo","merger","acquisition","buyback","dividend","ceo"] },
  { id: "tech",    label: "Big Tech & AI",          match: ["輝達","台積電","半導體","晶片","人工智慧","資料中心","微軟","蘋果","特斯拉","anthropic","claude","nvidia","apple","microsoft","amazon","tesla","meta","alphabet","google","broadcom","semiconductor","chip","ai ","artificial intelligence","openai","data center"] },
  { id: "commod",  label: "Hàng hoá & Tiền tệ",     match: ["油價","原油","黃金","比特幣","加密貨幣","以太坊","美元指數","oil","crude","opec","gold","copper","dollar index","currency","bitcoin","crypto","ether","natural gas"] },
  { id: "markets", label: "Thị trường chung",       match: [] },
];

// Loại thẳng: nội dung không liên quan thị trường lọt vào các feed tổng hợp.
export const BLOCK_TITLE = [
  // Rác của nguồn tiếng Trung: 鉅亨網 tự sinh hàng trăm bài "báo giá" không nội dung,
  // 中央社 trộn kết quả xổ số vào mục tài chính.
  "盤中速報", "盤後速報", "興櫃速報", "法人買賣超", "個股速報",
  "今彩539", "大樂透", "威力彩", "雙贏彩", "三星彩", "四星彩", "頭獎",
  "企業生日快樂",
  // Bản tin thị trường Đài Loan nội địa — không phải chứng khoán Mỹ. Chặn theo cụm từ
  // cụ thể, KHÔNG chặn riêng "台股": tiêu đề kiểu "輝達暫時過關激勵台美股齊揚" vẫn đáng giữ.
  "台股盤後", "台股盤前", "台股盤中", "台股收盤", "台股開盤", "三大法人", "外資買超",
  "外資賣超", "集中市場", "櫃買指數", "興櫃", "融資餘額", "期權盤後", "台指期",
  // Không phải tin thị trường
  "review", "podcast", "print edition", "recipe", "obituary", "crossword",
  "what to watch", "best deals", "gift guide", "horoscope", "photos of the",
  "opinion |", "letters to the editor", "cartoon", "quiz", "puzzle",
  // Clickbait bán lẻ / nội dung syndicated tràn vào feed Yahoo Finance
  "jim cramer", "cramer", "motley fool", "zacks", "insider monkey", "morning download",
  "should you buy", "is it too late to buy", "here's why you should", "millionaire",
  "best stocks to", "top stocks to", "stocks to buy now", "prediction:", "my top",
  "billionaire", "this dividend", "retire", "if you invested",
  // Rác khi tìm tin theo mã: hồ sơ giao dịch nội bộ máy sinh, clickbait "3 things"
  "director at", "director takes", "director receives", "director sells", "director buys", "insider sell", "insider buy",
  "form 4", "history says", "things to know", "things you should", "what to know", "here's what",
  "stock forecast", "price prediction", "is it a buy", "buy or sell", "before it's too late",
];

// Nguồn rác hay lọt qua Google News khi tìm theo mã: tổng hợp máy, clickbait, sàn crypto.
export const BLOCK_SOURCE = [
  "motley fool", "stockinvest", "kalkine", "ad hoc news", "okx", "marketbeat", "zacks",
  "insider monkey", "investorplace", "simply wall st", "simplywall", "gurufocus", "24/7 wall st",
  "sharewise", "stocktwits", "tickerreport", "americanbankingnews", "defense world",
  "etf daily news", "coinbase", "binance", "startupfortune", "msn", "newser",
];

export const BLOCK_URL = [
  "/lifestyle/", "/travel/", "/sports/", "/arts-culture/", "/arts/", "/life-work/",
  "/podcast", "/video/", "/food/", "/style/", "/books/", "/real-estate/", "/personal-finance/",
  "/investingclub/", "/pro/", "/select/", "/make-it/", "/slideshows/",
];

// Nhóm ngành của danh mục. Phân tích chạy theo nhóm: lý do KHÁCH QUAN (ngành, vĩ mô)
// viết một lần cho cả nhóm, lý do CHỦ QUAN (nội tại công ty) viết riêng từng mã.
// themes = từ khoá tin NGÀNH: mã không có tin công ty vẫn chạy theo tin ngành —
// quốc phòng chạy theo tin chiến tranh, bán dẫn theo tin kiểm soát xuất khẩu.
export const WATCH_GROUPS = [
  { id: "semi",     label: "Bán dẫn & hạ tầng AI",   note: "chip, thiết bị sản xuất chip, quang học cho trung tâm dữ liệu, và SoftBank như quỹ đầu tư AI",
    themes: ["semiconductor", "chip", "chipmaker", "export control", "tsmc", "micron", "memory chip", "data center", "ai spending", "ai capex", "hyperscaler", "nvidia", "openai", "gpu"] },
  { id: "bigtech",  label: "Big Tech & phần mềm",    note: "nền tảng, đám mây, phần mềm doanh nghiệp",
    themes: ["big tech", "cloud", "antitrust", "ftc", "doj", "app store", "advertising", "software", "saas", "artificial intelligence", "ai model", "openai", "anthropic"] },
  { id: "finance",  label: "Tài chính",              note: "ngân hàng đầu tư, ngân hàng thương mại, môi giới",
    themes: ["bank", "banks", "lender", "credit", "loan", "deposit", "federal reserve", "rate cut", "rate hike", "yield curve", "treasury yield", "ipo", "deal", "merger", "trading revenue", "basel"] },
  { id: "defense",  label: "Quốc phòng & vũ trụ",    note: "nhà thầu quốc phòng và SpaceX",
    themes: ["war", "military", "missile", "strike", "pentagon", "defense spending", "defense budget", "nato", "ukraine", "iran", "middle east", "taiwan strait", "china military", "arms", "weapons", "f-35", "nasa", "space", "satellite", "launch"] },
  { id: "consumer", label: "Tiêu dùng & xe điện",    note: "xe điện, giải trí, bán lẻ",
    themes: ["consumer spending", "retail sales", "consumer confidence", "tariff", "ev", "electric vehicle", "autos", "streaming", "box office", "theme park", "apparel", "holiday season", "inflation"] },
  { id: "index",    label: "Chỉ số & năng lượng",    note: "ETF chỉ số và dầu",
    themes: ["oil", "crude", "opec", "brent", "wti", "energy", "s&p 500", "nasdaq", "wall street", "stocks", "selloff", "rally", "fed", "cpi", "jobs report"] },
];

// Danh mục theo dõi riêng. aliases = tên công ty để bắt tin, khớp theo biên từ.
// Alias viết thường -> không phân biệt hoa thường. Alias VIẾT HOA chữ đầu -> phân
// biệt, dành cho tên trùng danh từ thường ("Apple" ≠ "the apple", "Gap" ≠ "gap").
// Mã ngắn (GS, MS...) không dùng làm từ khoá; chỉ nhận dạng "(GS)" hoặc "$GS".
// ETF để aliases rỗng: chỉ hiện giá.
export const WATCHLIST = [
  { sym: "NVDA", grp: "semi",  label: "Nvidia",            aliases: ["nvidia"] },
  { sym: "TSLA", grp: "consumer",  label: "Tesla",             aliases: ["tesla"] },
  { sym: "MSFT", grp: "bigtech",  label: "Microsoft",         aliases: ["microsoft"] },
  { sym: "AAPL", grp: "bigtech",  label: "Apple",             aliases: ["Apple", "iPhone", "Tim Cook"] },
  { sym: "AMZN", grp: "bigtech",  label: "Amazon",            aliases: ["amazon", "aws"] },
  { sym: "GOOGL", grp: "bigtech", label: "Alphabet",          aliases: ["alphabet", "google"] },
  { sym: "ASML", grp: "semi",  label: "ASML",              aliases: ["asml"] },
  { sym: "CRM", grp: "bigtech",   label: "Salesforce",        aliases: ["salesforce"] },
  { sym: "DIS", grp: "consumer",   label: "Disney",            aliases: ["disney"] },
  { sym: "GS", grp: "finance",    label: "Goldman Sachs",     aliases: ["goldman"] },
  { sym: "JPM", grp: "finance",   label: "JPMorgan",          aliases: ["jpmorgan", "jp morgan", "jamie dimon"] },
  { sym: "MS", grp: "finance",    label: "Morgan Stanley",    aliases: ["morgan stanley"] },
  { sym: "BAC", grp: "finance",   label: "Bank of America",   aliases: ["bank of america", "bofa"] },
  { sym: "GD", grp: "defense",    label: "General Dynamics",  aliases: ["general dynamics"] },
  { sym: "RTX", grp: "defense",   label: "RTX",               aliases: ["raytheon", "rtx corp"] },
  { sym: "LMT", grp: "defense",   label: "Lockheed Martin",   aliases: ["lockheed"] },
  { sym: "GLW", grp: "semi",   label: "Corning",           aliases: ["corning"] },
  { sym: "LITE", grp: "semi",  label: "Lumentum",          aliases: ["lumentum"] },
  { sym: "COHR", grp: "semi",  label: "Coherent",          aliases: ["Coherent Corp", "Coherent stock", "Coherent shares"] },
  { sym: "ESTC", grp: "bigtech",  label: "Elastic",           aliases: ["Elastic N.V", "Elasticsearch", "Elastic stock", "Elastic shares"] },
  { sym: "FUTU", grp: "finance",  label: "Futu",              aliases: ["futu"] },
  { sym: "GAP", grp: "consumer",   label: "Gap",               aliases: ["Gap Inc", "Old Navy", "Gap stock"] },
  { sym: "SFTBY", grp: "semi", label: "SoftBank",          aliases: ["softbank"] },
  { sym: "SPCX", grp: "defense",  label: "SpaceX",            aliases: ["spacex", "space exploration technologies"] },
  { sym: "SPY", grp: "index",   label: "S&P 500 ETF",       aliases: [] },
  { sym: "QQQ", grp: "index",   label: "Nasdaq 100 ETF",    aliases: [] },
  { sym: "SOXL", grp: "semi",  label: "Bán dẫn 3x",        aliases: [] },
  { sym: "XLF", grp: "finance",   label: "Tài chính ETF",     aliases: [] },
  { sym: "ITA", grp: "defense",   label: "Quốc phòng ETF",    aliases: [] },
  { sym: "USO", grp: "index",   label: "Dầu ETF",           aliases: [] },
];
