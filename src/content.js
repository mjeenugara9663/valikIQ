/* ===== SETTINGS YOU CAN CHANGE ===== */
/* Put your email address between the quotes to switch on the early-access form, e.g. 'hello@yourdomain.in' */
const CONTACT_EMAIL = '';
/* =================================== */

const GOT = '25 December 2026';
/* The day the BNS, BNSS and BSA text in this library was last compared with a copy of the Acts. It is shown at the top of every page. Change it only after a real check. */
const LAWCHECKED = '25 December 2026';
const COMMIT = '64244b2670b5dd860bfb3b05779e3c355f918fe8';
const GH = 'https://github.com/kanoonhq/open-laws/tree/' + COMMIT + '/data';
const PRIMER = 'https://calcuttahighcourt.gov.in/Notice-Files/general-notice/11707';
const AR = 'https://api.sci.gov.in/jonew/bosir/orderpdf/1992737.pdf';
const AN = 'https://api.sci.gov.in/supremecourt/2022/37889/37889_2022_5_2_67463_Judgement_15-Jan-2026.pdf';
const PJ = 'https://api.sci.gov.in/supremecourt/2025/52338/52338_2025_5_1501_71939_Judgement_02-Jul-2026.pdf';
const EB = 'https://api.sci.gov.in/jonew/judis/30019.pdf';
const VS = 'https://aphc.gov.in/docs/imp_judgements/Vineeta%20Sharma%20_%20Rakesh%20Sharma%20&%20Ors._1700823168.pdf';
const AP = 'https://aphc.gov.in/docs/imp_judgements/Arjun%20Panditrao%20Khotkar%20_%20Kailash%20Kushanrao%20Gorantyal%20And%20Ors._1701334263.pdf';
const D7 = 'https://delhihighcourt.nic.in/app/showFileJudgment/59510112025CRLMM78872025_204440.pdf';
const D3 = 'https://delhihighcourt.nic.in/app/showFileJudgment/75006122025FAOOS372025_114956.pdf';
const G45 = 'https://egazette.gov.in/WriteReadData/2023/250883.pdf';
const G46 = 'https://egazette.gov.in/WriteReadData/2023/250884.pdf';
const G47 = 'https://egazette.gov.in/WriteReadData/2023/250882.pdf';
const GSO = 'https://egazette.gov.in/WriteReadData/2024/255467.pdf';
const S850 = 'https://egazette.gov.in/WriteReadData/2024/252353.pdf';
const S848 = 'https://egazette.gov.in/WriteReadData/2024/252354.pdf';
const S849 = 'https://egazette.gov.in/WriteReadData/2024/252352.pdf';
const UP = 'https://uppolice.gov.in/site/writereaddata/siteContent/Three%20New%20Major%20Acts/';
const UPBNSS = UP + '202407031502194192BNSS2023-20-45.pdf';
const UPBNS = UP + '202406281710564823BNS_IPC_Comparative.pdf';
/* reference copies: [file name, public link to its section table, pages to subtract, link text] */
const REFCOPY = { 'A2023-45': ['BNS2023.pdf', UPBNS, 0, 'Similar table on the UP Police site'], 'A2023-46': ['BNSS2023.pdf', UPBNSS, 19, 'Same page on the UP Police site'], 'A2023-47': ['BSA2023.pdf', ''] };
const GNO = { 'A2023-45': 'CG-DL-E-25122023-250883', 'A2023-46': 'CG-DL-E-25122023-250884', 'A2023-47': 'CG-DL-E-25122023-250882' };
const START = { 'A2023-45': ['so850-2', ', except section 106(2)', 'S.O. 850(E)'], 'A2023-46': ['so848-2', ', except the First Schedule entry for BNS 106(2)', 'S.O. 848(E)'], 'A2023-47': ['so849-2', '', 'S.O. 849(E)'] };

/* page images: key -> [document name, page, url, note] */
const DOCS = {
  arnesh: ['Arnesh Kumar v. State of Bihar & Anr.', AR, 'Supreme Court of India'],
  antil: ['Satender Kumar Antil v. Central Bureau of Investigation & Anr.', AN, 'Supreme Court of India'],
  pooja: ['Pooja Ramesh Singh v. Jammu and Kashmir Bank Ltd. & Anr.', PJ, 'Supreme Court of India'],
  ebc: ['Eastern Book Company & Ors. v. D.B. Modak & Anr.', EB, 'Supreme Court of India'],
  vineeta: ['Vineeta Sharma v. Rakesh Sharma & Ors.', VS, 'Supreme Court Reports copy on the Andhra Pradesh High Court site'],
  arjun: ['Arjun Panditrao Khotkar v. Kailash Kushanrao Gorantyal and Ors.', AP, 'Supreme Court Reports copy on the Andhra Pradesh High Court site'],
  dhc7887: ['CRL.M.C. 7887/2025 (names of the parties not shown here)', D7, 'Delhi High Court'],
  fao37: ['Sanjay Gupta v. Sonakshi Gupta and Ors.', D3, 'Delhi High Court'],
  bns: ['Bharatiya Nyaya Sanhita, 2023 in the Gazette of India', G45, 'e-Gazette, Government of India'],
  bnss: ['Bharatiya Nagarik Suraksha Sanhita, 2023 in the Gazette of India', G46, 'e-Gazette, Government of India'],
  bsa: ['Bharatiya Sakshya Adhiniyam, 2023 in the Gazette of India', G47, 'e-Gazette, Government of India'],
  so2790: ['Notification S.O. 2790(E), 16 July 2024', GSO, 'e-Gazette, Government of India'],
  so850: ['Notification S.O. 850(E), 23 February 2024, on the start of the BNS', S850, 'e-Gazette, Government of India'],
  so848: ['Notification S.O. 848(E), 23 February 2024, on the start of the BNSS', S848, 'e-Gazette, Government of India'],
  so849: ['Notification S.O. 849(E), 23 February 2024, on the start of the BSA', S849, 'e-Gazette, Government of India']
};
const PAGE_NOTE = {
  'arnesh-1': 'The complainant’s name is blacked out in this copy.',
  'fao37-2': 'The family tree is blacked out in this copy.'
};

const JUDGMENTS = [
  { id: 'arnesh', about: 'When police may arrest on a section 498A complaint', court: 'Supreme Court of India', no: 'Criminal Appeal No. 1277 of 2014', date: '2014-07-02',
    cite: '2014 INSC 463; [2014] 8 S.C.R. 128', citeNote: 'Citation taken from the National Digital Library listing. It is not printed on the pages shown here.',
    bench: 'Justices Chandramauli Kr. Prasad and Pinaki Chandra Ghose', result: 'Appeal allowed. The provisional bail granted on 31 October 2013 was made absolute.', resultPage: 13,
    kw: '498a arrest police bail anticipatory dowry cruelty husband notice 41 41a magistrate detention',
    points: [
      ['Police must not arrest automatically when a section 498A case is registered. They must first be satisfied that arrest is necessary under section 41 of the CrPC.', 11],
      ['Every police officer is to have a checklist of the conditions in section 41(1)(b)(ii).', 12],
      ['The completed checklist goes to the Magistrate with the accused, along with the reasons and material that made the arrest necessary.', 12],
      ['The Magistrate must read that report and record satisfaction before authorising further detention.', 12],
      ['A decision not to arrest goes to the Magistrate within two weeks of the case being instituted. The district Superintendent of Police may extend this, with written reasons.', 12],
      ['A section 41A notice of appearance is to be served within two weeks of the case being instituted. The same officer may extend this, with written reasons.', 12],
      ['Officers who do not follow these directions face departmental action and contempt proceedings before the High Court.', 13],
      ['A Judicial Magistrate who authorises detention without recording reasons faces departmental action by the High Court.', 13],
      ['The directions also cover other offences punishable with imprisonment of up to seven years.', 13]],
    laws: ['A1860-45:498a', 'A1974-2:41', 'A1974-2:41a', 'A1961-28:4'], pages: [1, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] },
  { id: 'antil', about: 'Notice before arrest under section 35 of the BNSS', court: 'Supreme Court of India', no: 'MA No. 2034 of 2022 in MA No. 1849 of 2021 in SLP (Crl.) No. 5191 of 2021', date: '2026-01-15',
    cite: '2026 INSC 115', bench: 'Justices M.M. Sundresh and Nongmeikapam Kotiswar Singh', result: 'Order interpreting section 35 of the BNSS, with conclusions in paragraph 33.', resultPage: 21,
    kw: 'arrest police notice 35 35(3) bnss bail seven years 498a 41a',
    points: [
      ['A notice under section 35(3) is the rule for offences punishable with up to seven years. Arrest under section 35(6) read with 35(1)(b) is a clear exception (paragraph 31).', 20],
      ['Arrest is a discretion that helps an investigation. It is not mandatory (paragraph 33a).', 21],
      ['Before arresting, the officer must ask whether arrest is a necessity (paragraph 33b).', 21],
      ['For offences up to seven years, section 35(1)(b)(i) must be met along with at least one condition in section 35(1)(b)(ii) (paragraph 33c).', 21],
      ['Even when those conditions exist, arrest should not follow unless it is absolutely warranted (paragraph 33e).', 21],
      ['Arrest after a section 35(3) notice is not routine, and the officer is expected to be slow to use that power (paragraph 33f).', 22]],
    laws: ['A2023-46:35', 'A1974-2:41', 'A1974-2:41a'], pages: [1, 20, 21, 22] },
  { id: 'dhc7887', name: 'CRL.M.C. 7887/2025', about: 'Quashing a section 498A case after the parties settle', court: 'High Court of Delhi', no: 'CRL.M.C. 7887/2025', date: '2025-11-10',
    cite: '2025:DHC:10377', bench: 'Justice Amit Mahajan', result: 'Petition allowed. The FIR and everything that followed from it were quashed.', resultPage: 6,
    privacy: 'This was a family matter, so the parties are not named here. The official copy shows the full record.',
    kw: '498a 406 quash quashing settlement compromise compoundable mediation divorce 528 482 inherent powers',
    points: [
      ['Section 406 of the IPC is compoundable. Section 498A is not (paragraph 7).', 2],
      ['Using section 528 of the BNSS, which was section 482 of the CrPC, the High Court can quash an offence that is not compoundable when the parties have compromised (paragraph 8).', 2],
      ['The order sets out the Supreme Court’s guidelines from Narinder Singh v. State of Punjab. The power is to be used sparingly, and not for heinous offences such as murder or rape.', 3],
      ['The parties had settled, so continuing the case would have been an abuse of process (paragraph 10).', 6],
      ['The order leaves the rights of the minor child unaffected (paragraph 13).', 6]],
    laws: ['A1860-45:498a', 'A1860-45:406', 'A2023-46:528', 'A1974-2:482', 'A1974-2:320'], pages: [2, 3, 6] },
  { id: 'vineeta', about: 'A daughter’s equal share in coparcenary property', court: 'Supreme Court of India', no: 'Civil Appeal, Diary No. 32601 of 2018', date: '2020-08-11',
    cite: '[2020] 10 S.C.R. 135', bench: 'Justices Arun Mishra, S. Abdul Nazeer and M.R. Shah', result: 'Section 6 of the Hindu Succession Act interpreted. Only the headnote page is shown here.', resultPage: 1,
    kw: 'daughter share ancestral property coparcener coparcenary inheritance succession partition hindu joint family will',
    points: [
      ['Section 6, as substituted, makes a daughter a coparcener in the same way as a son, whether she was born before or after the amendment.', 1],
      ['The right comes by birth, so it does not matter whether her father was alive when the amendment took effect on 9 September 2005.', 1],
      ['The coparcenary itself must have existed on 9 September 2005.', 1],
      ['Even where a preliminary decree has been passed, daughters are to get a share equal to a son’s in pending final decree proceedings or in an appeal.', 1]],
    laws: ['A1956-30:6', 'A1956-30:8'], pages: [1] },
  { id: 'fao37', about: 'Whether a partition plaint can be rejected at the threshold', court: 'High Court of Delhi (Division Bench)', no: 'FAO(OS) 37/2025', date: '2025-12-06',
    cite: '2025:DHC:10907-DB', bench: 'Justices Anil Kshetarpal and Harish Vaidyanathan Shankar', result: 'Appeal dismissed.', resultPage: 12,
    kw: 'partition plaint rejection order vii rule 11 coparcener property civil suit',
    points: [
      ['The appeal challenged a judgment of 20 January 2025 in CS(OS) 1965/2012, which refused to reject the plaint under Order VII Rule 11 of the CPC.', 1],
      ['The question was whether the plaint, read as a whole, discloses a cause of action or should be rejected at the threshold.', 2],
      ['The Division Bench dismissed the appeal along with the pending applications.', 12]],
    laws: ['A1908-5:26', 'A1956-30:6'], pages: [1, 2, 12] },
  { id: 'arjun', about: 'The certificate needed for electronic evidence', court: 'Supreme Court of India', no: 'Civil Appeal Nos. 20825-20826 of 2017', date: '2020-07-14',
    cite: '[2020] 7 S.C.R. 180', bench: 'Justices R.F. Nariman, S. Ravindra Bhat and V. Ramasubramanian', result: 'The law on section 65B of the Evidence Act settled. Only the headnote page is shown here.', resultPage: 1,
    kw: 'electronic evidence certificate 65b 65b(4) 63 video recording computer record cctv whatsapp email phone',
    points: [
      ['A written certificate under section 65B(4) is a condition for admitting an electronic record. Oral evidence cannot take its place.', 1],
      ['No certificate is needed when the original document itself is produced.', 1],
      ['A party that did everything possible to get the certificate may be relieved of the requirement.', 1]],
    laws: ['A1872-1:65b', 'A1872-1:65a', 'A2023-47:63'], pages: [1] },
  { id: 'pooja', about: 'Citing AI-generated judgments that do not exist', court: 'Supreme Court of India', no: 'Civil Appeal No. 11950 of 2025', date: '2026-07-02',
    cite: '2026 INSC 668', bench: 'Justices Pamidighantam Sri Narasimha and Alok Aradhe', result: 'The NCLT’s judgment and the judgment in appeal were set aside.', resultPage: 1,
    kw: 'ai artificial intelligence fake citation hallucinated precedent advocate misconduct verify verification',
    points: [
      ['The Tribunal had relied on fake AI-generated material as if it were a precedent (paragraph 1).', 1],
      ['The Court wants AI used in aid of adjudication, with a human in control at every stage (paragraph 1).', 1],
      ['Citing AI-generated judgments without verifying them is misconduct by an advocate, and a serious lapse by a judge (paragraph 7).', 5],
      ['A decision that relies on such material is no decision in the eyes of the law and is to be set aside (paragraph 7).', 5]],
    laws: ['A2016-31:7', 'A1961-25:35'], lawNote: 'Related sections chosen by us. Read the judgment for the provisions it applies.', pages: [1, 5] },
  { id: 'ebc', about: 'Copyright in edited law reports', court: 'Supreme Court of India', no: 'Appeal (civil) 6472 of 2004', date: '2007-12-12',
    cite: 'Appeal (civil) 6472 of 2004', bench: 'Justices B.N. Agrawal and P.P. Naolekar', result: 'Only the first page is shown here. Read the official copy for the ruling.', resultPage: 1,
    kw: 'copyright law reports scc headnotes judgments publisher intellectual property',
    points: [
      ['The appellants publish the law report Supreme Court Cases, or SCC.', 1],
      ['They described the copy-editing, cross-references, paragraph numbering and headnotes they add to the raw text of judgments.', 1]],
    laws: ['A1957-14:52', 'A1957-14:13'], pages: [1] }
];
JUDGMENTS.forEach(j => { if (!j.name) j.name = DOCS[j.id][0]; j.url = DOCS[j.id][1]; });

/* proof images for sections */
const SEC_PROOF = {
  'A2023-45:85': ['bns-29', '100% match'], 'A2023-45:86': ['bns-29', '100% match'],
  'A2023-46:35': ['bnss-13', '99.4% match; the differences were scanning errors'],
  'A2023-47:63': ['bsa-23', '83.3% match on sub-sections (2) to (4); the rest of the section is on the next Gazette page, which was not captured'],
  'A1974-2:41a': ['arnesh-10', '100% match with the text quoted by the Supreme Court'],
  'A1974-2:41': ['arnesh-5', '89.3% match on clause (1)(b); the Court’s quotation leaves out sub-clause (i)']
};
['83', '84', '87', '88'].forEach(n => SEC_PROOF['A2023-45:' + n] = ['bns-29', '']);
['89', '90', '91', '92', '93', '94', '95', '96', '97'].forEach(n => SEC_PROOF['A2023-45:' + n] = ['bns-30', '']);
const GAZETTE = { 'A2023-45': G45, 'A2023-46': G46, 'A2023-47': G47 };
const INDIACODE = { 'A1860-45': 'https://indiacode.nic.in/handle/123456789/12850', 'A2023-45': 'https://www.indiacode.nic.in/handle/123456789/20062', 'A1908-5': 'https://indiacode.gov.in/handle/123456789/496430', 'A1872-9': 'https://indiacode.gov.in/handle/123456789/496413' };

/* Acts that a later Act in this library says are repealed: act -> [repealing section, 'later' if from a date to be notified] */
const REPEALED_BY = {};
[['act/2019/29:69', 'A1948-11 A1976-25 A1936-4 A1965-21'],
 ['act/2020/35:104', 'A1926-16 A1947-14 A1946-20'],
 ['act/2020/36:164', 'A1923-8 A1952-19 A1959-31 A1961-53 A1996-28 A2008-33 A1948-34 A1972-39 A1981-33'],
 ['act/2020/37:143', 'A1952-35 A1951-69 A1979-30 A1948-63 A1955-45 A1958-29 A1970-37 A1976-11 A1981-50 A1986-54 A1996-27 A1961-27 A1966-32'],
 ['act/2021/20:52', 'A1927-17'], ['act/2021/24:114', 'A1917-1'], ['act/2021/1:75', 'A1963-38'], ['act/2022/11:10', 'A1920-33'],
 ['act/2023/25:27', 'A2009-9'], ['act/2023/43:16', 'A1898-6'], ['act/2023/44:60', 'A1933-17 A1885-13'], ['act/2023/49:21', 'A1991-11'],
 ['act/2023/50:6', 'A1931-16'], ['act/2023/51:22', 'A1867-25'], ['act/2024/16:43', 'A1934-22'], ['act/2025/7:145', 'A1944-18'],
 ['act/2025/13:36', 'A1920-34 A1939-16 A1946-31 A2000-52'], ['act/2025/18:6', 'A1856-9'], ['act/2025/19:12', 'A1925-26'],
 ['act/2025/24:324', 'A1958-44 A1838-19'], ['act/2025/27:85', 'A1908-15'], ['act/2025/30:536', 'A1961-43'], ['act/2025/39:91', 'A1962-33 A2010-38'],
 ['act/2026/15:16', 'A1891-18'], ['act/2026/23:14', 'A2002-33'], ['act/2018/13:134', 'A1959-46 A1968-23'], ['act/2021/40:doc', 'A2020-20 A2020-21'],
 ['act/2015/20:132', 'A1952-74'], ['A2019-35:107', 'A1986-68'], ['A2019-30:60', 'A1956-102'], ['A1961-25:50', 'A1926-38'], ['A2009-12:26', 'A1983-27'],
 ['act/2023/21:58', 'A1948-16', 1], ['act/2023/26:56', 'A1947-48', 1], ['act/2025/36:37', 'A2005-42', 1], ['A2020-14:58', 'A1970-48', 1], ['A2020-15:58', 'A1973-59', 1]
].forEach(([by, l, later]) => l.split(' ').forEach(a => REPEALED_BY[a] = [by, later]));

const SHORT = { 'A1860-45': 'IPC', 'A1974-2': 'CrPC', 'A1872-1': 'Evidence Act', 'A2023-45': 'BNS', 'A2023-46': 'BNSS', 'A2023-47': 'BSA', 'A1908-5': 'CPC', 'constitution/1950/1': 'Constitution', 'A1881-26': 'NI Act' };
const KEY_ACTS = ['A1860-45', 'A2023-45', 'A1974-2', 'A2023-46', 'A1872-1', 'A2023-47', 'A1908-5', 'constitution/1950/1', 'A1872-9', 'A1881-26', 'A1882-4', 'A1963-47', 'A1963-36', 'A1955-25', 'A1956-30', 'A2005-43', 'A1988-59', 'A2019-35', 'A2000-21', 'act/2023/22', 'A2013-18', 'A2016-31', 'A1996-26', 'A2017-12', 'A1961-43', 'act/2025/30', 'act/2019/29', 'act/2020/35', 'act/2020/36', 'act/2020/37', 'A1961-25', 'A1985-61', 'A2003-15', 'A2012-32', 'A2005-22', 'A1897-10'];
const ALIAS = [['ka/2001/34', 'karnataka rent( control)?( act)?'], ['ka/1958/16', '(karnataka )?court.?fees?( and suits? valuation)? act|karnataka court.?fees?( and suits? valuation)?'], ['ka/1957/34', 'karnataka stamp( act)?'], ['ka/1964/4', 'karnataka police( act)?'], ['ka/1962/10', 'karnataka land reforms( act)?'], ['ka/1964/21', 'karnataka civil courts?( act)?'], ['ka/1979/2', 'ptcl( act)?'], ['ka/1959/11', 'karnataka co-?operative societies( act)?'], ['ka/1965/21', 'karnataka excise( act)?'], ['A2023-46', 'bnss|nagarik suraksha( sanhita)?'], ['A2023-45', 'bns|nyaya sanhita'], ['A2023-47', 'bsa|sakshya( adhiniyam)?'], ['A1860-45', 'ipc|apc|i\\.p\\.c\\.?|(indian )?penal code'], ['A1974-2', 'crpc|cr\\.? ?p\\.?c\\.?|(code of )?criminal procedure( code)?'],
  ['A1872-1', 'iea|(indian )?evidence act'], ['A1908-5', 'cpc|c\\.p\\.c\\.?|(code of )?civil procedure( code)?'], ['constitution/1950/1', 'constitution( of india)?|articles?|art\\.'], ['A1881-26', 'ni act|n\\.i\\. act|negotiable instruments( act)?'],
  ['A1955-25', 'hma|hindu marriage( act)?'], ['A1954-43', 'sma|special marriage( act)?'], ['A1956-30', 'hsa|hindu succession( act)?'], ['A1882-4', 'tpa|tp act|transfer of property( act)?'], ['A2000-21', 'it act|information technology( act)?'], ['A1988-59', 'mv act|motor vehicles?( act)?'],
  ['A2019-35', 'consumer protection( act)?'], ['A2013-18', 'companies act'], ['A2016-31', 'ibc|insolvency( and bankruptcy)?( code)?'], ['A2017-12', 'cgst( act)?|gst( act)?'], ['A2016-16', 'rera( act)?'], ['A2012-32', 'pocso( act)?'], ['A1985-61', 'ndps( act)?'], ['A2003-15', 'pmla'], ['A1999-42', 'fema'], ['act/2023/22', 'dpdp( act)?|dpdpa'],
  ['A2005-43', 'dv act|pwdva|domestic violence act'], ['A2013-14', 'posh( act)?'], ['A1996-26', 'arbitration( and conciliation)?( act)?'], ['A1872-9', '(indian )?contract act'], ['A1963-47', 'specific relief( act)?'], ['A1963-36', 'limitation act'], ['A2005-22', 'rti( act)?'], ['A2002-54', 'sarfaesi( act)?'], ['A1967-37', 'uapa'], ['A1988-49', 'pc act|prevention of corruption( act)?'], ['A1961-25', 'advocates act'], ['A1957-14', 'copyright act'], ['A1999-47', 'trade ?marks? act'], ['act/2025/30', 'income.?tax act,? 2025'], ['A1961-43', 'income.?tax act(,? 1961)?|it act 1961'], ['A2016-2', 'jj act'], ['A1897-10', 'general clauses( act)?']
].map(([a, r]) => [a, new RegExp('(^|[^a-z])(' + r + ')(?=$|[^a-z])', 'i')]);
const SYN = { anticipatory: 'apprehending', trademark: 'trade', trademarks: 'trade', streedhan: 'dowry', check: 'cheque', bounce: 'dishonour', bounced: 'dishonour', cheques: 'cheque', eviction: 'lease', evict: 'lease', tenant: 'lease', tenancy: 'lease', rent: 'lease rent', fir: 'cognizable', custody: 'custody guardian', alimony: 'alimony maintenance', daughter: 'coparcenary', daughters: 'coparcenary', share: 'interest', will: 'will wills', wills: 'wills', salary: 'wages', fired: 'retrenchment dismissal', termination: 'termination retrenchment', kidnap: 'kidnapping', murder: 'murder', scam: 'cheating', fraud: 'fraud cheating', hacking: 'computer', harassment: 'harassment cruelty', dowry: 'dowry', accident: 'accident', refund: 'return refund', privacy: 'privacy personal data', probate: 'probate', stay: 'stay', injunction: 'injunction', notice: 'notice', quash: 'inherent', quashing: 'inherent', theft: 'theft', stealing: 'theft', defamation: 'defamation', husband: 'husband', wife: 'wife', bail: 'bail', arrest: 'arrest', divorce: 'divorce' };
const STOP = new Set('section sections sec s u us of the act in a an is are can for to do i my how when what who whom which on by with from and or be it as at under law laws case cases if not does did was were they police'.split(' '));

/* cross-checked old -> new pairs, seen in the West Bengal Judicial Academy primer */
const CHECKED = new Set(('A1860-45:' + '124a 300 302 304a 354 366a 375 376 377 378 379 420 497 498a 499 511 120b 366b'.split(' ').join(' A1860-45:') + ' A1974-2:' + '41 125 154 156 161 164 173 197 200 313 357 374 437 438 439 482 31 91'.split(' ').join(' A1974-2:') + ' A1872-1:' + '3 8 17 24 25 27 32 45 65a 65b 101 103 114 118 135'.split(' ').join(' A1872-1:')).split(' '));
const EXTRA_MAP = [['A1860-45', '498A', 'A2023-45', '86', 'primer', ''], ['A1860-45', '511', 'A2023-45', '62', 'primer', ''], ['A1860-45', '120B', 'A2023-45', '61(2)', 'primer', ''], ['A1860-45', '366B', 'A2023-45', '141', 'primer', ''], ['A1974-2', '31', 'A2023-46', '25', 'primer', ''], ['A1974-2', '91', 'A2023-46', '94', 'primer', ''], ['A1974-2', '41A', 'A2023-46', '35', 'wording', '']];

const GROUPS = ['All areas', 'Personal & family', 'Property & finance', 'Criminal & civil', 'Business & technology'];
/* label, group, search words, sections, judgments, options */
const TOPICS = [
  ['Divorce', 1, 'divorce separation talaq mutual consent alimony maintenance marriage wife husband', 'A1955-25:13 A1955-25:13b A1954-43:27 A1954-43:28 A1939-8:2 A1955-25:25'],
  ['Child custody', 1, 'custody child guardian guardianship minor visitation', 'A1955-25:26 A1890-8:17 A1890-8:25 A1956-32:6 A1956-32:13'],
  ['Domestic violence', 1, 'domestic violence abuse cruelty 498a dowry harassment protection order wife safety', 'A2005-43:12 A2005-43:18 A2005-43:19 A2005-43:20 A2023-45:85 A2023-45:86', 'arnesh antil', { help: 1 }],
  ['Marriage registration', 1, 'marriage registration certificate court marriage special marriage', 'A1955-25:8 A1954-43:5 A1954-43:13'],
  ['Inheritance', 1, 'inheritance will wills succession probate heir ancestral daughter share property legal heir', 'A1956-30:6 A1956-30:8 A1956-30:15 A1925-39:59 A1925-39:63 A1925-39:222', 'vineeta fao37'],
  ['Senior citizen rights', 1, 'senior citizen parents elderly old age maintenance', 'A2007-56:4 A2007-56:5 A2007-56:23'],
  ['Property disputes', 2, 'property dispute possession flat builder rera sale deed registration partition title', 'A1963-47:6 A1882-4:54 A1908-16:17 A2016-16:18 A2016-16:31', 'fao37 vineeta'],
  ['Land disputes', 2, 'land acquisition compensation farm agricultural plot property boundary', 'A2013-30:4 A2013-30:11 A2013-30:64', '', { state: 'land' }],
  ['Rental agreements', 2, 'rent rental lease tenant landlord eviction tenancy agreement house property', 'A1882-4:105 A1882-4:106 A1882-4:111 A1908-16:17', '', { state: 'rent' }],
  ['Loan recovery', 2, 'loan recovery debt sarfaesi bank npa secured drt emi', 'A1993-51:19 A2002-54:13 A2002-54:14 A2002-54:17'],
  ['Banking disputes', 2, 'bank banking account rbi atm upi debt', 'A1949-10:35a A2002-54:17 A1993-51:19'],
  ['Cheque bounce', 2, 'cheque check bounce dishonour 138 negotiable instrument payment', 'A1881-26:138 A1881-26:139 A1881-26:142 A1881-26:143a'],
  ['Criminal cases', 3, 'criminal fir police arrest complaint chargesheet trial murder theft 498a cheating', 'A2023-46:173 A2023-46:35 A2023-46:187 A2023-46:193 A2023-46:528', 'arnesh antil dhc7887'],
  ['Civil disputes', 3, 'civil suit injunction limitation court contract breach agreement', 'A1908-5:9 A1908-5:26 A1908-5:89 A1963-36:3 A1963-36:5 A1963-47:38', 'fao37'],
  ['Bail matters', 3, 'bail anticipatory arrest custody jail 438 439 498a remand', 'A2023-46:480 A2023-46:482 A2023-46:483 A2023-46:187 A1974-2:437 A1974-2:438 A1974-2:439', 'arnesh antil'],
  ['Consumer complaints', 3, 'consumer complaint defective product refund service deficiency', 'A2019-35:2 A2019-35:34 A2019-35:35 A2019-35:38'],
  ['Motor accidents', 3, 'motor accident mact claim insurance vehicle hit and run compensation', 'A1988-59:161 A1988-59:164 A1988-59:166 A1988-59:173'],
  ['Employment disputes', 3, 'employment job salary wages termination labour gratuity workplace harassment posh retrenchment', 'act/2019/29:17 act/2019/29:45 act/2020/35:53 act/2020/35:70 act/2020/36:53 A2013-14:9'],
  ['Corporate law', 4, 'corporate company director insolvency shareholder board nclt', 'A2013-18:3 A2013-18:7 A2013-18:149 A2016-31:7 A2016-31:9'],
  ['Cybercrime', 4, 'cyber cybercrime online fraud hacking identity theft phishing upi scam', 'A2000-21:43 A2000-21:66c A2000-21:66d A2023-45:318'],
  ['Intellectual property', 4, 'intellectual copyright trademark trade mark patent ip brand logo', 'A1957-14:51 A1957-14:52 A1957-14:63 A1999-47:29 A1999-47:134 A1970-39:48', 'ebc', { not: 'property' }],
  ['Data privacy', 4, 'data privacy dpdp personal data consent', 'act/2023/22:4 act/2023/22:6 act/2023/22:8 act/2023/22:11 act/2023/22:12'],
  ['Startup registration', 4, 'startup registration company llp incorporation business', 'A2013-18:7 A2008-6:11 A2008-6:12'],
  ['Taxation', 4, 'tax taxation gst income tax itr assessment notice return', 'A2017-12:25 A2017-12:73 A2017-12:74 A2017-12:107 act/2025/30:263']
].map(([t, g, kw, laws, js, o]) => ({ t, g, kw: (t.toLowerCase() + ' ' + kw), laws: laws.split(' '), js: (js || '').split(' ').filter(Boolean), o: o || {} }));
const PREP = ['', 'family records or correspondence', 'agreements, statements or receipts', 'notices, orders or incident records', 'contracts, filings or digital records'];

/* prepared answers: every sentence carries its sources */
const ANSWERS = [
  { q: 'Can police arrest straight away in a 498A case?', a: [
    ['Not automatically. Police must first be satisfied that arrest is necessary.', ['J:arnesh:11']],
    ['For offences punishable with up to seven years, a notice to appear is the rule and arrest is the exception.', ['J:antil:20', 'L:A2023-46:35']],
    ['Section 498A carries up to three years, so it falls in that group. The same offence is now in sections 85 and 86 of the BNS.', ['L:A1860-45:498a', 'L:A2023-45:85', 'P:bns-29']],
    ['To arrest, the officer needs reason to believe the offence was committed and at least one listed ground, such as preventing tampering with evidence.', ['J:antil:21', 'P:bnss-13']]] },
  { q: 'Does a daughter get an equal share in coparcenary property?', a: [
    ['Yes. In a joint Hindu family governed by Mitakshara law, a coparcener’s daughter has the same rights as a son.', ['L:A1956-30:6']],
    ['The right comes by birth, so it does not depend on her father being alive on 9 September 2005. The coparcenary must have existed on that date.', ['J:vineeta:1']]] },
  { q: 'Do I need a certificate to use an electronic record as evidence?', a: [
    ['Usually, yes. Section 63(4) of the BSA asks for a certificate each time the record is submitted. It replaced section 65B(4) of the Evidence Act.', ['L:A2023-47:63', 'P:bsa-23', 'L:A1872-1:65b']],
    ['On the old section, the Supreme Court held that oral evidence cannot replace the certificate, but none is needed if the original document itself is produced.', ['J:arjun:1']]] },
  { q: 'Can I cite a judgment that an AI tool gave me?', a: [
    ['Only after you have verified it. The Supreme Court has called citing AI-generated judgments without verification misconduct by an advocate.', ['J:pooja:5']]] }
];
