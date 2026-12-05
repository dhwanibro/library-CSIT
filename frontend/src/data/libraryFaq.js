// FLAME Vivekananda Library — FAQ (chatbot-ready version shared by the library).
// Each entry: id, category, question, answer (light markdown), keywords (extra words people use).
// To update an answer, edit it here — no retraining or API keys needed.

export const LIBRARY_LINKS = {
  website: 'https://library.flame.edu.in/',
  opac: 'https://flamelibrary.ourlib.in/',
  liveCirculation: 'http://192.168.1.79:81/',
  email: 'library@flame.edu.in',
  phone: '020-6790 6144 / 6130',
}

export const FAQ = [
  {
    id: 'timings',
    category: 'Visiting',
    question: 'What are the library timings?',
    answer: 'The library is open from **9:00 AM to 1:00 AM every day**, except on public holidays declared by FLAME University.',
    keywords: 'timings hours open opening close closing time schedule when today tonight night late sunday weekend',
  },
  {
    id: 'email',
    category: 'Contact',
    question: 'What is the library email ID?',
    answer: 'You can contact the library at library@flame.edu.in.',
    keywords: 'email mail contact address write reach',
  },
  {
    id: 'phone',
    category: 'Contact',
    question: 'What is the library phone number?',
    answer: 'The contact numbers are **020-6790 6144 / 6130**.',
    keywords: 'phone number call telephone contact mobile landline',
  },
  {
    id: 'opac-search',
    category: 'Finding books',
    question: 'How do I search the Library WebOPAC?',
    answer:
      'Open the library catalogue (OPAC) at https://flamelibrary.ourlib.in/ — or go to https://library.flame.edu.in/ and click the **Physical Collection** tab — then search by title, author, subject or keyword.',
    keywords: 'opac webopac catalogue catalog search koha find book title author subject keyword',
  },
  {
    id: 'availability',
    category: 'Finding books',
    question: 'How can I check if a book is available in the library?',
    answer:
      '- Go to https://library.flame.edu.in/ (or the OPAC at https://flamelibrary.ourlib.in/).\n- Click the **Physical Collection** tab.\n- Choose what to search by (title, author, subject, etc.).\n- Enter your keyword — the result shows whether copies are available or issued.',
    keywords: 'available availability check book copy copies in stock shelf issued physical',
  },
  {
    id: 'locate',
    category: 'Finding books',
    question: 'How can I locate a book on the shelves?',
    answer:
      'Books are arranged by the **Dewey Decimal Classification (000–999)**. Note the call number from the catalogue and follow the shelf labels. Library staff are happy to help if you can’t find it.',
    keywords: 'locate find shelf shelves rack where call number dewey ddc classification arranged',
  },
  {
    id: 'borrowing',
    category: 'Borrowing',
    question: 'How many books can I borrow and for how long?',
    answer:
      '| Item type | Loan period | Faculty | Student | Staff |\n|---|---|---|---|---|\n| General books | 14 days | 5 items | 5 items | 3 items |\n| Course reference books | 90 days | 15 items | 6 items | Not issued |\n| Magazine / journal | 2 days | 1 item | 1 item | 1 item |\n| CD / DVD | 1 day | 1 item | 1 item | 1 item |\n| Reference collection | Not issued | — | — | — |\n\nAdditional books may be issued with Dean/VC approval.',
    keywords: 'borrow borrowing issue loan limit how many books items period days duration lend checkout return date due faculty student staff',
  },
  {
    id: 'registration',
    category: 'Membership',
    question: 'What is the procedure for library registration?',
    answer: 'Registration is a **one-time** process. Visit the Library Admin Office with your ID card number to get it activated.',
    keywords: 'register registration membership member join activate account card new',
  },
  {
    id: 'bags',
    category: 'Rules',
    question: 'Is my bag allowed inside the library?',
    answer: 'No. Bags must be kept at the **security desk** before you enter the library.',
    keywords: 'bag bags backpack allowed inside carry security desk luggage',
  },
  {
    id: 'reference-location',
    category: 'Finding books',
    question: 'Where are project reports, dictionaries, handbooks and reference books kept?',
    answer: 'They are in **Reading Room A on the 2nd floor**.',
    keywords: 'project reports dictionary dictionaries handbook handbooks reference books where kept reading room floor',
  },
  {
    id: 'ill',
    category: 'Borrowing',
    question: 'Can I get a book that is not available in our library?',
    answer: 'Yes — the library can arrange an **interlibrary loan**. Please contact the library staff for help.',
    keywords: 'not available interlibrary loan ill another library outside get book missing request',
  },
  {
    id: 'newspapers',
    category: 'Borrowing',
    question: 'Can we borrow newspapers and magazines?',
    answer: 'No. Newspapers and magazines are for reading **inside the library** only.',
    keywords: 'newspaper newspapers magazine magazines periodicals borrow take home',
  },
  {
    id: 'suggest',
    category: 'Collection',
    question: 'Can I suggest a book for the library?',
    answer: 'Yes! Suggest it through your faculty member, or write to library@flame.edu.in.',
    keywords: 'suggest suggestion recommend request purchase buy new book order acquisition',
  },
  {
    id: 'koha',
    category: 'Collection',
    question: 'What is Koha?',
    answer: 'Koha is the library management software FLAME Vivekananda Library uses to catalogue and manage all its resources.',
    keywords: 'koha software system lms ils library management',
  },
  {
    id: 'eresources',
    category: 'E-resources',
    question: 'How can I access online resources like EBSCO, ProQuest, JSTOR or Scopus?',
    answer:
      'Go to https://library.flame.edu.in/, sign in with your **GSuite (FLAME Google) account**, and open the **Off-Campus Access** tab. Available databases include EBSCO, ProQuest, JSTOR, Taylor & Francis, Emerald, Scopus, Project MUSE, APA PsycInfo, APA PsycArticles, EBSCO Academic & Business e-books, CMIE Prowess and CMIE CPHS.',
    keywords:
      'online resources eresources e-resources database databases ebsco proquest jstor taylor francis emerald scopus project muse apa psycinfo psycarticles ebooks e-books cmie prowess cphs journal articles access off campus remote home outside',
  },
  {
    id: 'remote-db',
    category: 'E-resources',
    question: 'Do I need to visit the library to access databases?',
    answer: 'No. Most databases work **remotely**: go to https://library.flame.edu.in/, sign in with your GSuite (FLAME Google) account and open the **Off-Campus Access** tab. A few limited-access resources can only be used inside the library.',
    keywords: 'visit library access databases remote remotely home off campus need come physically',
  },
  {
    id: 'request-article',
    category: 'E-resources',
    question: 'How do I request articles, reports or theses not available in the library?',
    answer:
      'Email library@flame.edu.in with the web link, DOI, or full details (author, title, year, publisher, etc.).',
    keywords: 'request article articles paper report thesis theses dissertation doi not available document delivery',
  },
  {
    id: 'computers',
    category: 'Facilities',
    question: 'Are computers available in the library?',
    answer: 'Yes. More than **60 computers** are available for students in the **1st floor Computer Lab**.',
    keywords: 'computer computers pc laptop desktop lab systems available use',
  },
  {
    id: 'dvds',
    category: 'Collection',
    question: 'Are DVDs catalogued in the library?',
    answer: 'Yes. DVDs are catalogued and kept in **Reading Room B (Audio Visual Section), 2nd floor**.',
    keywords: 'dvd dvds cd cds audio visual av media films movies catalogued',
  },
  {
    id: 'book-drop',
    category: 'Borrowing',
    question: 'How can I return books if the library is closed?',
    answer: 'Use the **Book Drop Box** outside the library during non-working hours.',
    keywords: 'return books closed after hours drop box book drop night late',
  },
  {
    id: 'investment-lab',
    category: 'Facilities',
    question: 'Who can access the FLAME Investment Lab terminals?',
    answer: 'Only FLAME University members. You can book **up to 2 sessions a day, 20 minutes each**.',
    keywords: 'investment lab terminal terminals bloomberg finance booking book session slot',
  },
  {
    id: 'lost-found',
    category: 'Rules',
    question: 'What should I do if I find or lose an item in the library?',
    answer: 'Report it immediately to library staff or to **Lost & Found at the circulation desk**.',
    keywords: 'lost found lose missing item belongings wallet phone forgot left',
  },
  {
    id: 'visitors',
    category: 'Visiting',
    question: 'Are visitors and parents allowed in the library?',
    answer: 'Yes, but they must be **escorted** by library staff or an authorised university representative.',
    keywords: 'visitor visitors parents guest guests outsider allowed entry alumni',
  },
  {
    id: 'photocopy',
    category: 'Facilities',
    question: 'Can I photocopy library material?',
    answer:
      'Yes, except when:\n- the item is too fragile,\n- copying would violate copyright, or\n- a donor agreement prohibits it.\n\nIf unsure, check with the Reprographics section.',
    keywords: 'photocopy xerox copy copying print printing printer scan scanner reprographics',
  },
  {
    id: 'wifi',
    category: 'Facilities',
    question: 'Is Wi-Fi available in the library?',
    answer: 'Yes. Wi-Fi is available strictly for academic and research use, under the university IT policy.',
    keywords: 'wifi wi-fi internet network wireless connect',
  },
  {
    id: 'reserve',
    category: 'Borrowing',
    question: 'Can I reserve a book that is issued to someone else?',
    answer: 'Yes. Place a reservation through the library website — you’ll get an email when the book is available.',
    keywords: 'reserve reservation hold book issued someone else queue waitlist',
  },
  {
    id: 'accessibility',
    category: 'Visiting',
    question: 'Is the library accessible for physically challenged users?',
    answer: 'Yes. The library has specialised access systems and allows **proxy users** for members with physical challenges.',
    keywords: 'accessible accessibility disabled disability physically challenged wheelchair handicap proxy',
  },
  {
    id: 'belongings',
    category: 'Rules',
    question: 'What is the policy on personal belongings?',
    answer: 'Don’t leave belongings unattended — the library is not responsible for lost or damaged items.',
    keywords: 'personal belongings unattended responsible policy laptop valuables',
  },
  {
    id: 'dos-donts',
    category: 'Rules',
    question: 'What are the do’s and don’ts in the library?',
    answer:
      '| Do | Don’t |\n|---|---|\n| Show your ID card or use the biometric scan | Eat or drink (water in spill-proof bottles is fine) |\n| Keep silence | Use mobile phones inside (keep them on silent) |\n| Handle books carefully | Mark, damage or tear books |\n| Use discussion rooms for group study | Hold discussions in open reading areas |\n| Use Wi-Fi for academic work | Visit unauthorised websites |\n| Return books on time | Leave belongings unattended |\n| Follow emergency evacuation plans | Run or misuse lifts in emergencies |\n| Keep the space clean | Tamper with RFID systems or infrastructure |',
    keywords: 'dos donts do dont rules etiquette allowed not allowed food eat drink silence phone mobile discussion behaviour conduct',
  },
]

export const SUGGESTED_QUESTIONS = [
  'How many people are in the library right now?',
  'What are the library timings?',
  'How many books can a student borrow?',
  'How do I access JSTOR from home?',
  'How many books does the library have?',
  'What was the footfall last month?',
]
