import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatCleanDevanagariConjuncts } from '../db';

// Comprehensive offline Hindi dictionary for instant 0ms top-ranked accuracy
// (Indian student/parent names, surnames, subcastes, places, school & administrative terms)
export const COMMON_HINDI_DICTIONARY: Record<string, string> = {
  // Common Male Names
  ram: 'राम',
  rama: 'रामा',
  shyam: 'श्याम',
  shyama: 'श्यामा',
  mohan: 'मोहन',
  sohan: 'सोहन',
  rohan: 'रोहन',
  rakesh: 'राकेश',
  rajesh: 'राजेश',
  dinesh: 'दिनेश',
  suresh: 'सुरेश',
  ramesh: 'रमेश',
  mahesh: 'महेश',
  mukesh: 'मुकेश',
  kamlesh: 'कमलेश',
  lokesh: 'लोकेश',
  yogesh: 'योगेश',
  ganesh: 'गणेश',
  naresh: 'नरेश',
  haresh: 'हरेश',
  umesh: 'उमेश',
  ritesh: 'रितेश',
  hitesh: 'हितेश',
  jitesh: 'जितेश',
  nitesh: 'नितेश',
  brijesh: 'बृजेश',
  rajeev: 'राजीव',
  rajiv: 'राजीव',
  sanjeev: 'संजीव',
  sanjiv: 'संजीव',
  vijay: 'विजय',
  ajay: 'अजय',
  sanjay: 'संजय',
  vinay: 'विनय',
  uday: 'उदय',
  abhay: 'अभय',
  akshay: 'अक्षय',
  rahul: 'राहुल',
  rohit: 'रोहित',
  mohit: 'मोहित',
  sumit: 'सुमित',
  amit: 'अमित',
  ankit: 'अंकित',
  lalit: 'ललित',
  punit: 'पुनीत',
  puneet: 'पुनीत',
  vineet: 'विनीत',
  vinit: 'विनीत',
  sunil: 'सुनील',
  anil: 'अनिल',
  kapil: 'कपिल',
  nikhil: 'निखिल',
  akhil: 'अखिल',
  sahil: 'साहिल',
  manoj: 'मनोज',
  saroj: 'सरोज',
  pankaj: 'पंकज',
  neeraj: 'नीरज',
  niraj: 'नीरज',
  suraj: 'सूरज',
  dhiraj: 'धीरज',
  dheeraj: 'धीरज',
  yuvraj: 'युवराज',
  vikas: 'विकास',
  vikash: 'विकास',
  vikkas: 'विकास',
  prakash: 'प्रकाश',
  akash: 'आकाश',
  aakash: 'आकाश',
  subhash: 'सुभाष',
  kailash: 'कैलाश',
  avinash: 'अविनाश',
  deepak: 'दीपक',
  dipak: 'दीपक',
  sandeep: 'संदीप',
  sandip: 'संदीप',
  pradeep: 'प्रदीप',
  pradip: 'प्रदीप',
  kuldeep: 'कुलदीप',
  kuldip: 'कुलदीप',
  praveen: 'प्रवीण',
  pravin: 'प्रवीण',
  naveen: 'नवीन',
  navin: 'नवीन',
  ashok: 'अशोक',
  alok: 'आलोक',
  vinod: 'विनोद',
  pramod: 'प्रमोद',
  santosh: 'संतोष',
  ashutosh: 'आशुतोष',
  shubham: 'शुभम',
  shivam: 'शिवम',
  satyam: 'सत्यम',
  sundar: 'सुंदर',
  sunder: 'सुंदर',
  bharat: 'भारत',
  arjun: 'अर्जुन',
  karan: 'करण',
  varun: 'वरुण',
  tarun: 'तरुण',
  arun: 'अरुण',
  aman: 'अमन',
  naman: 'नमन',
  raman: 'रमन',
  chaman: 'चमन',
  pavan: 'पवन',
  pawan: 'पवन',
  madan: 'मदन',
  sadan: 'सदन',
  jagdish: 'जगदीश',
  harish: 'हरीश',
  girish: 'गिरीश',
  manish: 'मनीष',
  ashish: 'आशीष',
  satish: 'सतीश',
  nitish: 'नीतीश',
  kshitij: 'क्षितिज',
  vishal: 'विशाल',
  kunal: 'कुणाल',
  vikram: 'विक्रम',
  vivek: 'विवेक',
  abhishek: 'अभिषेक',
  anurag: 'अनुराग',
  piyush: 'पीयूष',
  priyanshu: 'प्रियांशु',
  himanshu: 'हिमांशु',
  shashank: 'शशांक',
  mayank: 'मयंक',
  harsh: 'हर्ष',
  harshit: 'हर्षित',
  harshvardhan: 'हर्षवर्धन',
  yash: 'यश',
  yashwant: 'यशवंत',
  hemant: 'हेमंत',
  vasant: 'वसंत',
  prashant: 'प्रशांत',
  sushant: 'सुशांत',
  nishant: 'निशांत',
  jayant: 'जयंत',
  anant: 'अनंत',
  aaditya: 'आदित्य',
  aditya: 'आदित्य',
  aarav: 'आरव',
  arav: 'आरव',
  aayush: 'आयुष',
  ayush: 'आयुष',
  kartik: 'कार्तिक',
  kartikeya: 'कार्तिकेय',
  krishna: 'कृष्ण',
  krishnaa: 'कृष्णा',
  kanha: 'कान्हा',
  govind: 'गोविंद',
  arvind: 'अरविंद',
  mukund: 'मुकुंद',
  anand: 'आनंद',
  devendra: 'देवेंद्र',
  devender: 'देवेन्द्र',
  virendra: 'वीरेंद्र',
  virender: 'वीरेंद्र',
  birendra: 'वीरेंद्र',
  mahendra: 'महेंद्र',
  mahender: 'महेंद्र',
  rajendra: 'राजेंद्र',
  rajender: 'राजेन्द्र',
  surendra: 'सुरेंद्र',
  surender: 'सुरेन्द्र',
  narendra: 'नरेंद्र',
  narender: 'नरेन्द्र',
  jitendra: 'जितेंद्र',
  jitender: 'जितेन्द्र',
  dharmendra: 'धर्मेंद्र',
  dharmender: 'धर्मेन्द्र',
  ravindra: 'रविंद्र',
  ravinder: 'रविंद्र',
  bhupendra: 'भूपेंद्र',
  upendra: 'उपेंद्र',
  satyendra: 'सत्येंद्र',
  yogendra: 'योगेंद्र',
  nagendra: 'नागेंद्र',
  pushpendra: 'पुष्पेंद्र',
  gajendra: 'गजेन्द्र',
  shailendra: 'शैलेंद्र',
  sourabh: 'सौरभ',
  saurabh: 'सौरभ',
  gaurav: 'गौरव',
  vaibhav: 'वैभव',
  rishabh: 'ऋषभ',
  anubhav: 'अनुभव',
  madhav: 'माधव',
  raghav: 'राघव',
  keshav: 'केशव',
  pranav: 'प्रणव',
  surya: 'सूर्य',
  arya: 'आर्य',
  acharya: 'आचार्य',
  gyan: 'ज्ञान',
  kshama: 'क्षमा',
  chhattisgarh: 'छत्तीसगढ़',
  om: 'ओम',
  omkar: 'ओंकार',
  omveer: 'ओमवीर',
  omprakash: 'ओमप्रकाश',
  balram: 'बलराम',
  radhe: 'राधे',
  radheshyam: 'राधेश्याम',
  gopal: 'गोपाल',
  krishnapal: 'कृष्णपाल',
  shiv: 'शिव',
  shankar: 'शंकर',
  bholenath: 'भोलेनाथ',
  ganpat: 'गणपत',
  bhagirath: 'भागीरथ',
  dashrath: 'दशरथ',
  dasharath: 'दशरथ',
  laxman: 'लक्ष्मण',
  lakshman: 'लक्ष्मण',
  hanuman: 'हनुमान',
  kalu: 'कालू',
  babulal: 'बाबूलाल',
  chunnilal: 'चुन्नीलाल',
  mohanlal: 'मोहनलाल',
  shantilal: 'शांतिलाल',
  mangilal: 'मांगीलाल',
  khemraj: 'खेमराज',
  bherulal: 'भेरूलाल',
  nanalal: 'नानालाल',
  jagannath: 'जगन्नाथ',
  ashwin: 'अश्‍विन',
  ashvin: 'अश्‍विन',
  ashwini: 'अश्‍विनी',
  ashvini: 'अश्‍विनी',
  vishwas: 'विश्‍वास',
  ishwar: 'ईश्‍वर',
  eshwar: 'ईश्‍वर',
  parmeshwar: 'परमेश्‍वर',
  maheshwar: 'महेश्‍वर',
  nageshwar: 'नागेश्‍वर',
  rajeshwar: 'राजेश्‍वर',
  yogeshwar: 'योगेश्‍वर',
  bhuvneshwar: 'भुवनेश्‍वर',
  bhupeshwar: 'भूपेश्‍वर',
  lokeshwar: 'लोकेश्‍वर',
  harishchandra: 'हरिश्‍चंद्र',
  nishchay: 'निश्‍चय',
  shlok: 'श्‍लोक',
  shakti: 'शक्‍ति',
  bhakti: 'भक्‍ति',
  mukti: 'मुक्‍ति',
  vishwanath: 'विश्‍वनाथ',
  kailashchandra: 'कैलाशचंद्र',
  ramprasad: 'रामप्रसाद',
  rameshwar: 'रामेश्‍वर',
  siyaram: 'सियाराम',
  ramlal: 'रामलाल',
  ramsingh: 'रामसिंह',
  ramvilas: 'रामविलास',
  ramji: 'रामजी',
  ramcharan: 'रामचरण',
  ramsevak: 'रामसेवक',
  ramkumar: 'रामकुमार',
  ramkishan: 'रामकिशन',
  rambabu: 'रामबाबू',
  hariram: 'हरिराम',
  sitaram: 'सीताराम',
  ghanshyam: 'घनश्याम',
  narayan: 'नारायण',
  lakhan: 'लखन',
  bhagwan: 'भगवान',
  chandra: 'चंद्र',
  chandrakant: 'चंद्रकांत',
  chandrashekhar: 'चंद्रशेखर',
  suryaprakash: 'सूर्यप्रकाश',
  dev: 'देव',
  lal: 'लाल',
  prasad: 'प्रसाद',
  dhar: 'धार',
  kumar: 'कुमार',

  // Common Female Names
  kumari: 'कुमारी',
  devi: 'देवी',
  bai: 'बाई',
  kunwar: 'कुंवर',
  pooja: 'पूजा',
  puja: 'पूजा',
  aarti: 'आरती',
  arti: 'आरती',
  neha: 'नेहा',
  sneha: 'स्नेहा',
  priya: 'प्रिया',
  priyanka: 'प्रियंका',
  anita: 'अनीता',
  sunita: 'सुनीता',
  kavita: 'कविता',
  savita: 'सविता',
  babita: 'बबीता',
  lalita: 'ललिता',
  mamta: 'ममता',
  samta: 'समता',
  sarita: 'सरिता',
  sangita: 'संगीता',
  sangeeta: 'संगीता',
  geeta: 'गीता',
  gita: 'गीता',
  seeta: 'सीता',
  sita: 'सीता',
  rita: 'रीता',
  reeta: 'रीता',
  nita: 'नीता',
  neeta: 'नीता',
  seema: 'सीमा',
  reema: 'रीमा',
  reena: 'रीना',
  meena: 'मीना',
  mina: 'मीना',
  teena: 'टीना',
  tina: 'टीना',
  beena: 'बीना',
  bina: 'बीना',
  heena: 'हीना',
  hema: 'हेमा',
  rekha: 'रेखा',
  surekha: 'सुरेखा',
  lekha: 'लेखा',
  usha: 'उषा',
  asha: 'आशा',
  lata: 'लता',
  neelam: 'नीलम',
  nilam: 'नीलम',
  poonam: 'पूनम',
  punam: 'पूनम',
  sonam: 'सोनम',
  komal: 'कोमल',
  payal: 'पायल',
  kajal: 'काजल',
  sheetal: 'शीतल',
  shital: 'शीतल',
  pinki: 'पिंकी',
  pinky: 'पिंकी',
  rinki: 'रिंकी',
  sharda: 'शारदा',
  radha: 'राधा',
  radhika: 'राधिका',
  laxmi: 'लक्ष्मी',
  lakshmi: 'लक्ष्मी',
  saraswati: 'सरस्वती',
  durga: 'दुर्गा',
  parvati: 'पार्वती',
  gayatri: 'गायत्री',
  savitri: 'सावित्री',
  kaushalya: 'कौशल्या',
  koshalya: 'कौशल्या',
  kiran: 'किरण',
  pushpa: 'पुष्पा',
  manisha: 'मनीषा',
  varsha: 'वर्षा',
  harshita: 'हर्षिता',
  bhavna: 'भावना',
  vandana: 'वंदना',
  archana: 'अर्चना',
  rachna: 'रचना',
  jyoti: 'ज्योति',
  anjali: 'अंजलि',
  anjli: 'अंजलि',
  shivani: 'शिवानी',
  sonali: 'सोनाली',
  monika: 'मोनिका',
  nikita: 'निकिता',
  ritika: 'रितिका',
  muskan: 'मुस्कान',
  khushi: 'खुशी',
  khushboo: 'खुशबू',
  preeti: 'प्रीति',
  priti: 'प्रीति',
  simran: 'सिमरन',
  tanvi: 'तन्वी',
  aditi: 'अदिति',
  ananya: 'अनन्या',
  nandini: 'नंदिनी',
  roshni: 'रोशनी',
  saloni: 'सलोनी',
  pragya: 'प्रज्ञा',
  divya: 'दिव्या',
  shweta: 'श्वेता',
  megha: 'मेघा',
  sakshi: 'साक्षी',
  aakanksha: 'आकांक्षा',
  akanksha: 'आकांक्षा',
  vaishali: 'वैशाली',
  pallavi: 'पल्लवी',
  madhuri: 'माधुरी',
  rupali: 'रूपाली',
  dipali: 'दीपाली',
  deepali: 'दीपाली',
  deepa: 'दीपा',
  dipika: 'दीपिका',
  deepika: 'दीपिका',
  swati: 'स्वाति',
  shruti: 'श्रुति',
  smriti: 'स्मृति',
  shrishti: 'सृष्टि',
  srishti: 'सृष्टि',
  bharti: 'भारती',
  bharati: 'भारती',
  shanta: 'शांता',
  kanta: 'कांता',
  kamla: 'कमला',
  bimla: 'बिमला',
  vimla: 'विमला',
  nirmala: 'निर्मला',
  shakuntala: 'शकुंतला',
  sumitra: 'सुमित्रा',
  kalpana: 'कल्पना',
  sadhna: 'साधना',
  kalyani: 'कल्याणी',
  nandani: 'नंदनी',
  janaki: 'जानकी',
  janki: 'जानकी',
  rukmani: 'रुक्मणी',
  jamna: 'जमना',
  jamuna: 'जमुना',
  ganga: 'गंगा',
  munni: 'मुन्नी',
  guddi: 'गुड्डी',
  shashi: 'शशि',
  shobha: 'शोभा',
  chanda: 'चंदा',
  chandni: 'चांदनी',
  champa: 'चंपा',
  tara: 'तारा',
  maya: 'माया',
  chhaya: 'छाया',
  kiranbala: 'किरणबाला',
  ranjana: 'रंजना',
  suman: 'सुमन',
  kusum: 'कुसुम',
  indu: 'इंदु',
  bindu: 'बिंदु',
  madhu: 'मधु',
  ritu: 'ऋतु',
  neetu: 'नीतू',
  nitu: 'नीतू',
  sweety: 'स्वीटी',
  nancy: 'नैंसी',

  // Surnames, Castes & Subcastes (including MP / Dhar region)
  singh: 'सिंह',
  sing: 'सिंह',
  sharma: 'शर्मा',
  verma: 'वर्मा',
  varma: 'वर्मा',
  gupta: 'गुप्ता',
  patel: 'पटेल',
  yadav: 'यादव',
  joshi: 'जोशी',
  jain: 'जैन',
  chouhan: 'चौहान',
  chauhan: 'चौहान',
  rathore: 'राठौर',
  rathor: 'राठौर',
  rathaur: 'राठौड़',
  rathod: 'राठौड़',
  mishra: 'मिश्रा',
  pandey: 'पांडे',
  tiwari: 'तिवारी',
  dubey: 'दुबे',
  shukla: 'शुक्ला',
  chaudhary: 'चौधरी',
  choudhary: 'चौधरी',
  chaudhari: 'चौधरी',
  choudhari: 'चौधरी',
  jat: 'जाट',
  jaat: 'जाट',
  gurjar: 'गुर्जर',
  gujjar: 'गुर्जर',
  bhil: 'भील',
  bheel: 'भील',
  bhilala: 'भिलाला',
  barela: 'बरेला',
  patidar: 'पाटीदार',
  patelia: 'पटेलिया',
  pateliya: 'पटेलिया',
  tadaki: 'तड़की',
  tadvi: 'तड़वी',
  mankar: 'मानकर',
  damor: 'डामोर',
  maida: 'मैड़ा',
  meda: 'मेड़ा',
  katara: 'कटारा',
  bhabhar: 'भाभर',
  bhuriya: 'भूरिया',
  bairwa: 'बैरवा',
  meghwal: 'मेघवाल',
  khatik: 'खटीक',
  balai: 'बलाई',
  malviya: 'मालवीय',
  baghel: 'बघेल',
  chandel: 'चंदेल',
  sisodiya: 'सिसोदिया',
  sisodia: 'सिसोदिया',
  solanki: 'सोलंकी',
  parmar: 'परमार',
  panwar: 'पंवार',
  pawar: 'पवार',
  tomar: 'तोमर',
  bhadoriya: 'भदौरिया',
  rajput: 'राजपूत',
  thakur: 'ठाकुर',
  dwivedi: 'द्विवेदी',
  trivedi: 'त्रिवेदी',
  chaturvedi: 'चतुर्वेदी',
  pathak: 'पाठक',
  upadhyay: 'उपाध्याय',
  tripathi: 'त्रिपाठी',
  shrivastava: 'श्रीवास्तव',
  srivastava: 'श्रीवास्तव',
  saxena: 'सक्सेना',
  mathur: 'माथुर',
  bhatnagar: 'भटनागर',
  kulshrestha: 'कुलश्रेष्ठ',
  agarwal: 'अग्रवाल',
  agrawal: 'अग्रवाल',
  bansal: 'बंसल',
  garg: 'गर्ग',
  goyal: 'गोयल',
  mittal: 'मित्तल',
  maheshwari: 'माहेश्वरी',
  khandelwal: 'खंडेलवाल',
  porwal: 'पोरवाल',
  mahajan: 'महाजन',
  kulkarni: 'कुलकर्णी',
  deshmukh: 'देशमुख',
  patil: 'पाटिल',
  kulkarni2: 'कुलकर्णी',
  kushwah: 'कुशवाह',
  kushwaha: 'कुशवाहा',
  maurya: 'मौर्य',
  saini: 'सैनी',
  kumbhkar: 'कुंभकार',
  kumhar: 'कुम्हार',
  prajapati: 'प्रजापति',
  vishwakarma: 'विश्वकर्मा',
  jangid: 'जांगिड़',
  lohar: 'लोहार',
  suthar: 'सुथार',
  soni: 'सोनी',
  swarnkar: 'स्वर्णकार',
  darji: 'दर्जी',
  namdev: 'नामदेव',
  chhipa: 'छीपा',
  teli: 'तेली',
  rathore2: 'राठौड़',
  sahu: 'साहू',
  sen: 'सेन',
  nai: 'नाई',
  dhobi: 'धोबी',
  rajak: 'रजक',
  ahirwar: 'अहिरवार',
  jatav: 'जाटव',
  koli: 'कोली',
  kachi: 'काछी',
  kachhi: 'काछी',
  lodhi: 'लोधी',
  kurmi: 'कुर्मी',
  kanjar: 'कंजर',
  banjara: 'बंजारा',
  nayak: 'नायक',
  naik: 'नायक',
  gond: 'गोंड',
  korku: 'कोरकू',
  baiga: 'बैगा',
  sahariya: 'सहरिया',
  bhatt: 'भट्ट',
  bhatia: 'भाटिया',
  arora: 'अरोड़ा',
  kapoor: 'कपूर',
  khanna: 'खन्ना',
  malhotra: 'मल्होत्रा',
  mehta: 'मेहता',
  sethi: 'सेठी',
  gautam: 'गौतम',
  rawat: 'रावत',
  bisht: 'बिष्ट',
  negi: 'नेगी',
  shinde: 'शिंदे',
  jadhav: 'जाधव',
  more: 'मोरे',
  gaikwad: 'गायकवाड़',
  chavan: 'चव्हाण',
  khan: 'खान',
  ali: 'अली',
  ahmed: 'अहमद',
  ahmad: 'अहमद',
  mohammad: 'मोहम्मद',
  mohammed: 'मोहम्मद',
  md: 'मोहम्मद',
  shaikh: 'शेख',
  sheikh: 'शेख',
  ansari: 'अंसारी',
  siddiqui: 'सिद्दीकी',
  qureshi: 'कुरैशी',
  mansuri: 'मंसूरी',
  pathan: 'पठान',
  mirza: 'मिर्जा',
  begum: 'बेगम',
  bano: 'बानो',
  khatoon: 'खातून',
  shree: 'श्री',
  shri: 'श्री',
  smt: 'श्रीमती',

  // Administrative, Places, School & Common Hindi Words
  gram: 'ग्राम',
  nagar: 'नगर',
  ward: 'वार्ड',
  tehsil: 'तहसील',
  tahsil: 'तहसील',
  zila: 'जिला',
  jila: 'जिला',
  post: 'पोस्ट',
  district: 'जिला',
  block: 'ब्लॉक',
  vikaskhand: 'विकासखंड',
  thana: 'थाना',
  panchayat: 'पंचायत',
  janpad: 'जनपद',
  kasba: 'कस्बा',
  mohalla: 'मोहल्ला',
  colony: 'कॉलोनी',
  gali: 'गली',
  road: 'रोड',
  marg: 'मार्ग',
  indore: 'इंदौर',
  bhopal: 'भोपाल',
  ujjain: 'उज्जैन',
  gwalior: 'ग्वालियर',
  jabalpur: 'जबलपुर',
  badnawar: 'बदनावर',
  sardarpur: 'सरदारपुर',
  manawar: 'मनावर',
  kukshi: 'कुक्षी',
  dharampuri: 'धरमपुरी',
  pithampur: 'पीथमपुर',
  gandhwani: 'गंधवानी',
  nalchha: 'नालछा',
  tirla: 'तिरला',
  bagh: 'बाग',
  dahi: 'दही',
  prathmik: 'प्राथमिक',
  madhyamik: 'माध्यमिक',
  uchhatar: 'उच्चतर',
  vidhyalay: 'विद्यालय',
  vidyalaya: 'विद्यालय',
  vidyalay: 'विद्यालय',
  shala: 'शाला',
  school: 'स्कूल',
  model: 'मॉडल',
  utkrisht: 'उत्कृष्ट',
  govt: 'शासकीय',
  government: 'शासकीय',
  shaskiya: 'शासकीय',
  madhya: 'मध्य',
  pradesh: 'प्रदेश',
  bharat2: 'भारत',
  india: 'इंडिया',
  hindu: 'हिन्दू',
  muslim: 'मुस्लिम',
  sikh: 'सिख',
  isai: 'ईसाई',
  jain2: 'जैन',
  buddh: 'बौद्ध',
  utteern: 'उत्तीर्ण',
  uttirn: 'उत्तीर्ण',
  anuttirn: 'अनुत्तीर्ण',
  pass: 'उत्तीर्ण',
  passed: 'उत्तीर्ण',
  fail: 'अनुत्तीर्ण',
  praman: 'प्रमाण',
  patra: 'पत्र',
  charitra: 'चरित्र',
  uttam: 'उत्तम',
  shresth: 'श्रेष्ठ',
  achchha: 'अच्छा',
  samanya: 'सामान्य',
  niyamit: 'नियमित',
  anupasthit: 'अनुपस्थित',
  upasthit: 'उपस्थित',
  kaksha: 'कक्षा',
  shreni: 'श्रेणी',
  pratham: 'प्रथम',
  dwitiya: 'द्वितीय',
  tritiya: 'तृतीय',
  pariksha: 'परीक्षा',
  varsh: 'वर्ष',
  dinank: 'दिनांक',
  janm: 'जन्म',
  tithi: 'तिथि',
  pravesh: 'प्रवेश',
  nirgam: 'निर्गम',
  sthanantaran: 'स्थानांतरण',
  naam: 'नाम',
  pita: 'पिता',
  mata: 'माता',
  jati: 'जाति',
  upjati: 'उपजाति',
  dharm: 'धर्म',
  ling: 'लिंग',
  balak: 'बालक',
  balika: 'बालिका',
  chhatra: 'छात्र',
  chhatraa: 'छात्रा',
  vidyarthi: 'विद्यार्थी',
  purv: 'पूर्व',
  pichhli: 'पिछली',
  agrim: 'अग्रिम',
  padonnati: 'पदोन्नति',
  swachchh: 'स्वच्छ',
  vyavahar: 'व्यवहार',
  aacharan: 'आचरण',
  santoshjanak: 'संतोषजनक',
  adhyayan: 'अध्ययन',
  nirantar: 'निरंतर',
  karana: 'करना',
  karta: 'करता',
  karti: 'करती',
  hai: 'है',
  hain: 'हैं',
  aur: 'और',
  evam: 'एवं',
  tatha: 'तथा',
  ke: 'के',
  ki: 'की',
  ka: 'का',
  ko: 'को',
  se: 'से',
  me: 'में',
  mein: 'में',
  par: 'पर',
  nahi: 'नहीं',
  nahin: 'नहीं',
  haan: 'हाँ',
  ji: 'जी',
  kripaya: 'कृपया',
  dhanyawad: 'धन्यवाद',
  shubh: 'शुभ',
  mangal: 'मंगल',
  prabhat: 'प्रभात',
  namaste: 'नमस्ते',
};

// Ranked multi-option phonetic lattice for Google Hindi Input Tool quality offline generation
interface LatticeEdge {
  out: string;
  len: number;
  cost: number;
  nextConsonant: boolean;
}

const isVowelChar = (c: string): boolean =>
  c === 'a' || c === 'e' || c === 'i' || c === 'o' || c === 'u' ||
  c === 'A' || c === 'E' || c === 'I' || c === 'O' || c === 'U';

const isRomanConsonant = (c: string): boolean =>
  /^[bcdfghjklmnpqrstvwxyzBCDFGHJKLMNPQRSTVWXYZ]$/.test(c);

const VOWEL_START_RULES: [string, [string, number][]][] = [
  ['aai', [['आई', 0], ['आइ', 0.4]]],
  ['aao', [['आओ', 0]]],
  ['aau', [['आऊ', 0], ['आउ', 0.4]]],
  ['aee', [['आई', 0.1], ['एई', 0.5]]],
  ['aa', [['आ', 0], ['अ', 0.9]]],
  ['ai', [['ऐ', 0], ['अइ', 0.5], ['ए', 0.6]]],
  ['au', [['औ', 0], ['अउ', 0.6]]],
  ['ou', [['औ', 0.1], ['ओउ', 0.6]]],
  ['ee', [['ई', 0], ['इ', 0.7]]],
  ['ii', [['ई', 0], ['इ', 0.7]]],
  ['oo', [['ऊ', 0], ['उ', 0.7]]],
  ['uu', [['ऊ', 0], ['उ', 0.7]]],
  ['ri', [['ऋ', 0.2], ['रि', 0.25], ['री', 0.65]]],
  ['ru', [['ऋ', 0.25], ['रु', 0.2], ['रू', 0.6]]],
  ['A', [['आ', 0], ['अ', 0.6]]],
  ['I', [['ई', 0], ['इ', 0.5]]],
  ['U', [['ऊ', 0], ['उ', 0.5]]],
  ['E', [['ए', 0], ['ऐ', 0.5]]],
  ['O', [['ओ', 0], ['औ', 0.5]]],
  ['a', [['अ', 0], ['आ', 0.45]]],
  ['e', [['ए', 0], ['ऐ', 0.55], ['इ', 0.7]]],
  ['i', [['इ', 0], ['ई', 0.5]]],
  ['o', [['ओ', 0], ['औ', 0.6]]],
  ['u', [['उ', 0], ['ऊ', 0.5]]],
];

const MATRA_RULES: [string, [string, number][]][] = [
  ['aai', [['ाई', 0], ['ाइ', 0.5]]],
  ['aee', [['ाई', 0.1], ['ेई', 0.6]]],
  ['aao', [['ाओ', 0]]],
  ['aau', [['ाऊ', 0], ['ाउ', 0.5]]],
  ['aa', [['ा', 0], ['', 0.85]]],
  ['ai', [['ै', 0], ['े', 0.55], ['ाई', 0.7]]],
  ['ae', [['ै', 0.15], ['े', 0.25]]],
  ['au', [['ौ', 0], ['ो', 0.6]]],
  ['ou', [['ौ', 0.1], ['ो', 0.55]]],
  ['ee', [['ी', 0], ['ि', 0.55]]],
  ['ii', [['ी', 0], ['ि', 0.55]]],
  ['oo', [['ू', 0], ['ु', 0.55]]],
  ['uu', [['ू', 0], ['ु', 0.55]]],
  ['ei', [['ै', 0.2], ['े', 0.25], ['ी', 0.6]]],
  ['A', [['ा', 0], ['', 0.7]]],
  ['I', [['ी', 0], ['ि', 0.5]]],
  ['U', [['ू', 0], ['ु', 0.5]]],
  ['E', [['े', 0], ['ै', 0.5]]],
  ['O', [['ो', 0], ['ौ', 0.5]]],
  ['i', [['ि', 0], ['ी', 0.4]]],
  ['u', [['ु', 0], ['ू', 0.4]]],
  ['e', [['े', 0], ['ै', 0.55]]],
  ['o', [['ो', 0], ['ौ', 0.55]]],
];

const CONSONANT_RULES: [string, [string, number][]][] = [
  // Multi-letter special clusters
  ['shree', [['श्री', 0]]],
  ['shri', [['श्री', 0], ['श्रि', 0.7]]],
  ['shr', [['श्र', 0]]],
  ['Shr', [['श्र', 0]]],
  ['ksh', [['क्ष', 0], ['क्श', 0.7]]],
  ['Ksh', [['क्ष', 0]]],
  ['chh', [['छ', 0], ['च्छ', 0.5]]],
  ['Chh', [['छ', 0]]],
  ['jny', [['ज्ञ', 0], ['ज्न्य', 0.8]]],
  ['dny', [['ज्ञ', 0], ['द्न्य', 0.8]]],
  ['ggy', [['ज्ञ', 0], ['ग्ग्य', 0.8]]],
  ['gn', [['ज्ञ', 0.3], ['ग्न', 0.35], ['गْن', 0.9]]],
  ['gy', [['ज्ञ', 0.05], ['ग्य', 0.35]]],
  ['Gy', [['ज्ञ', 0]]],

  // Digraphs
  ['Th', [['ठ', 0], ['थ', 0.75]]],
  ['th', [['थ', 0], ['ठ', 0.35], ['त', 0.8]]],
  ['Dh', [['ढ', 0], ['ध', 0.75], ['ढ़', 0.6]]],
  ['dh', [['ध', 0], ['ढ', 0.4], ['ढ़', 0.65]]],
  ['Sh', [['ष', 0], ['श', 0.6]]],
  ['sh', [['श', 0], ['ष', 0.4], ['स', 0.85]]],
  ['ch', [['च', 0], ['छ', 0.45]]],
  ['Ch', [['छ', 0.1], ['च', 0.25]]],
  ['kh', [['ख', 0], ['ख़', 0.55]]],
  ['Kh', [['ख', 0], ['ख़', 0.55]]],
  ['gh', [['घ', 0], ['ग़', 0.65]]],
  ['Gh', [['घ', 0]]],
  ['jh', [['झ', 0]]],
  ['Jh', [['झ', 0]]],
  ['ph', [['फ', 0], ['फ़', 0.45]]],
  ['Ph', [['फ', 0], ['फ़', 0.45]]],
  ['bh', [['भ', 0]]],
  ['Bh', [['भ', 0]]],
  ['rh', [['ढ़', 0], ['ढ', 0.45], ['रह', 0.7]]],
  ['Rh', [['ढ़', 0]]],
  ['ng', [['ंग', 0.15], ['ङ', 0.8]]],
  ['nh', [['न्ह', 0.1], ['ंह', 0.35]]],
  ['mh', [['म्ह', 0.1], ['ंह', 0.4]]],

  // Retroflex uppercase single letters
  ['T', [['ट', 0], ['त', 0.75]]],
  ['D', [['ड', 0], ['द', 0.75], ['ड़', 0.55]]],
  ['N', [['ण', 0], ['न', 0.75]]],

  // Dental / standard single consonants
  ['t', [['त', 0], ['ट', 0.32]]],
  ['d', [['द', 0], ['ड', 0.35], ['ड़', 0.6]]],
  ['n', [['न', 0], ['ण', 0.4]]],
  ['k', [['क', 0], ['क़', 0.75]]],
  ['K', [['क', 0]]],
  ['g', [['ग', 0], ['ग़', 0.75]]],
  ['G', [['ग', 0]]],
  ['c', [['क', 0.15], ['च', 0.25], ['स', 0.3]]],
  ['C', [['क', 0.15], ['च', 0.25]]],
  ['j', [['ज', 0], ['ज़', 0.5]]],
  ['J', [['ज', 0], ['ज़', 0.5]]],
  ['z', [['ज़', 0], ['ज', 0.35]]],
  ['Z', [['ज़', 0], ['ज', 0.35]]],
  ['p', [['प', 0]]],
  ['P', [['प', 0]]],
  ['f', [['फ', 0.05], ['फ़', 0.15]]],
  ['F', [['फ', 0.05], ['फ़', 0.15]]],
  ['b', [['ब', 0]]],
  ['B', [['ब', 0]]],
  ['m', [['म', 0]]],
  ['M', [['म', 0]]],
  ['y', [['य', 0]]],
  ['Y', [['य', 0]]],
  ['r', [['र', 0], ['ड़', 0.75]]],
  ['R', [['र', 0], ['ड़', 0.75]]],
  ['l', [['ल', 0], ['ळ', 0.85]]],
  ['L', [['ल', 0]]],
  ['v', [['व', 0]]],
  ['V', [['व', 0]]],
  ['w', [['व', 0]]],
  ['W', [['व', 0]]],
  ['s', [['स', 0], ['श', 0.42], ['ष', 0.75]]],
  ['S', [['स', 0], ['श', 0.42]]],
  ['h', [['ह', 0]]],
  ['H', [['ह', 0]]],
  ['x', [['क्स', 0.1], ['क्ष', 0.25]]],
  ['X', [['क्स', 0.1], ['क्ष', 0.25]]],
  ['q', [['क़', 0.1], ['क', 0.2]]],
  ['Q', [['क़', 0.1], ['क', 0.2]]],
];

interface BeamState {
  text: string;
  cost: number;
  lastWasConsonant: boolean;
  lastRomanVowel: boolean;
}

const beamResultCache = new Map<string, string[]>();

function runPhoneticBeamSearch(rawWord: string, maxResults = 10): string[] {
  const word = rawWord.trim();
  if (!word) return [];
  const cacheKey = `${word}:${maxResults}`;
  const cached = beamResultCache.get(cacheKey);
  if (cached) return cached;

  const n = word.length;
  const BEAM_WIDTH = 28;

  let beam: BeamState[] = [
    { text: '', cost: 0, lastWasConsonant: false, lastRomanVowel: false }
  ];

  // Position-by-position priority queue / layer expansion
  const layers: Map<number, BeamState[]> = new Map();
  layers.set(0, beam);

  const pushState = (pos: number, state: BeamState) => {
    let arr = layers.get(pos);
    if (!arr) {
      arr = [];
      layers.set(pos, arr);
    }
    arr.push(state);
  };

  for (let i = 0; i < n; i++) {
    const currentLayer = layers.get(i);
    if (!currentLayer || currentLayer.length === 0) continue;

    // Deduplicate by (text, lastWasConsonant, lastRomanVowel) keeping min cost
    const dedup = new Map<string, BeamState>();
    for (const st of currentLayer) {
      const k = `${st.text}|${st.lastWasConsonant ? 1 : 0}|${st.lastRomanVowel ? 1 : 0}`;
      const prev = dedup.get(k);
      if (!prev || st.cost < prev.cost) {
        dedup.set(k, st);
      }
    }
    const pruned = Array.from(dedup.values())
      .sort((a, b) => a.cost - b.cost)
      .slice(0, BEAM_WIDTH);

    for (const st of pruned) {
      const ch = word[i];
      const nextCh = i + 1 < n ? word[i + 1] : '';
      const chLower = ch.toLowerCase();
      const nextLower = nextCh.toLowerCase();

      // 1. Explicit uppercase M as Anusvara (ं) after vowel/consonant
      if (ch === 'M' && i > 0) {
        pushState(i + 1, {
          text: st.text + 'ं',
          cost: st.cost + 0.05,
          lastWasConsonant: false,
          lastRomanVowel: false
        });
      }

      // 2. Nasal n/m as Anusvara (ं) / Chandrabindu (ँ) / Half-nasal when preceded by vowel (or consonant+a) and followed by consonant or end
      if (
        (chLower === 'n' || chLower === 'm') &&
        st.lastRomanVowel &&
        !st.lastWasConsonant &&
        (i + 1 === n || isRomanConsonant(nextCh))
      ) {
        // Anusvara before stops/sibilants (e.g., ankit, sanjay, santosh, pankaj, singh, mein, hain)
        const isStopBefore =
          nextLower !== '' &&
          !'yrlvwhnm'.includes(nextLower);
        const isWordFinalHain = i + 1 === n && word.toLowerCase().endsWith('in');
        pushState(i + 1, {
          text: st.text + 'ं',
          cost: st.cost + (isStopBefore || isWordFinalHain ? 0.08 : 0.45),
          lastWasConsonant: false,
          lastRomanVowel: false
        });

        // Chandrabindu (e.g. chaand, gaon, haan)
        if (nextLower === '' || isStopBefore) {
          pushState(i + 1, {
            text: st.text + 'ँ',
            cost: st.cost + 0.65,
            lastWasConsonant: false,
            lastRomanVowel: false
          });
        }
      }

      // Special case: 'ngh' at end or before vowel -> 'ंह' (singh -> सिंह) or 'ंघ' (सिंघ)
      if (
        word.slice(i, i + 3).toLowerCase() === 'ngh' &&
        st.lastRomanVowel &&
        !st.lastWasConsonant
      ) {
        pushState(i + 3, {
          text: st.text + 'ंह',
          cost: st.cost + 0.05,
          lastWasConsonant: true,
          lastRomanVowel: false
        });
        pushState(i + 3, {
          text: st.text + 'ंघ',
          cost: st.cost + 0.2,
          lastWasConsonant: true,
          lastRomanVowel: false
        });
      }

      // 3. Vowel / Matra expansion
      if (!st.lastWasConsonant) {
        // Check independent vowels ONLY if we are at start OR previous token was a vowel/anusvara (hiatus like 'aai', 'raju'?)
        // Wait: if st.text ends with a vowel/matra/anusvara or is empty, independent vowel is allowed!
        if (i === 0 || st.lastRomanVowel) {
          let vowelMatched = false;
          for (const [pat, outs] of VOWEL_START_RULES) {
            if (word.startsWith(pat, i)) {
              for (const [dev, c] of outs) {
                pushState(i + pat.length, {
                  text: st.text + dev,
                  cost: st.cost + c + (i > 0 ? 0.25 : 0),
                  lastWasConsonant: false,
                  lastRomanVowel: true
                });
              }
              vowelMatched = true;
              break;
            }
          }
          if (vowelMatched) {
            // Also allow single-char step if multi-char matched (except exact single char)
          }
        }
      } else {
        // After a consonant: Matra or inherent schwa
        // Check 'ri' after consonant (e.g., krishna -> कृ/क्रि, srishti -> सृ, prithvi -> पृ)
        if (word.slice(i, i + 2).toLowerCase() === 'ri' && i > 0) {
          pushState(i + 2, {
            text: st.text + 'ृ',
            cost: st.cost + 0.15,
            lastWasConsonant: false,
            lastRomanVowel: true
          });
          pushState(i + 2, {
            text: st.text + '्रि',
            cost: st.cost + 0.18,
            lastWasConsonant: false,
            lastRomanVowel: true
          });
          pushState(i + 2, {
            text: st.text + '्री',
            cost: st.cost + 0.55,
            lastWasConsonant: false,
            lastRomanVowel: true
          });
        }

        // Check multi-char & single-char matras (excluding single 'a')
        for (const [pat, outs] of MATRA_RULES) {
          if (word.startsWith(pat, i)) {
            for (const [matra, c] of outs) {
              pushState(i + pat.length, {
                text: st.text + matra,
                cost: st.cost + c,
                lastWasConsonant: false,
                lastRomanVowel: true
              });
            }
            break;
          }
        }

        // Single 'a' after consonant: inherent schwa '' vs 'ा' matra
        if (ch === 'a') {
          const isWordEnd = i === n - 1;
          const isSingleSyllableWord = (i <= 2 && n - i <= 3) && !isVowelChar(nextCh);
          if (isWordEnd) {
            // Word-ending 'a' in Hindi names (sharma, gupta, priya, kavita) strongly prefers 'ा', with '' as close variant
            pushState(i + 1, {
              text: st.text + 'ा',
              cost: st.cost + 0.05,
              lastWasConsonant: false,
              lastRomanVowel: true
            });
            pushState(i + 1, {
              text: st.text,
              cost: st.cost + 0.55,
              lastWasConsonant: false,
              lastRomanVowel: true
            });
          } else {
            // Medial 'a': inherent schwa (कमल, भारत, मदन) AND 'ा' (राम, भारत, सागर)
            pushState(i + 1, {
              text: st.text,
              cost: st.cost + (isSingleSyllableWord ? 0.35 : 0.05),
              lastWasConsonant: false,
              lastRomanVowel: true
            });
            pushState(i + 1, {
              text: st.text + 'ा',
              cost: st.cost + (isSingleSyllableWord ? 0.1 : 0.45),
              lastWasConsonant: false,
              lastRomanVowel: true
            });
          }
        }
      }

      // 4. Rakar conjunct ('r' right after another consonant, e.g., pr, kr, gr, tr, dr, br, vr, mr, fr, sr)
      if (chLower === 'r' && st.lastWasConsonant) {
        pushState(i + 1, {
          text: st.text + '्र',
          cost: st.cost + 0.06,
          lastWasConsonant: true,
          lastRomanVowel: false
        });
      }

      // 5. Reph ('r' right before another consonant, e.g., sharma, verma, arjun, surya, aarti, harsh, varsha)
      if (chLower === 'r' && !st.lastWasConsonant && i + 1 < n && isRomanConsonant(nextCh) && nextLower !== 'h') {
        pushState(i + 1, {
          text: st.text + 'र्',
          cost: st.cost + 0.04,
          lastWasConsonant: false,
          lastRomanVowel: false
        });
      }

      // 6. General Consonant Rules (both full consonant and half-consonant halant before another consonant)
      let matchedAnyConsonant = false;
      for (const [pat, outs] of CONSONANT_RULES) {
        if (word.startsWith(pat, i)) {
          matchedAnyConsonant = true;
          const afterPatIdx = i + pat.length;
          const afterPatCh = afterPatIdx < n ? word[afterPatIdx] : '';
          const followedByConsonant =
            afterPatIdx < n &&
            isRomanConsonant(afterPatCh) &&
            afterPatCh.toLowerCase() !== 'r';

          // Check if previous state was a consonant with NO vowel in between (e.g., typing 'k' then 't' -> 'क्त')
          // Wait: if st.lastWasConsonant is true, inserting C2 right after C1 creates C1C2 without halant unless C1 emitted halant!
          // So if st.lastWasConsonant is true, we can ALSO retrofit halant on st.text -> st.text + '्' + dev!
          for (const [dev, c] of outs) {
            if (st.lastWasConsonant) {
              // Prefer halant conjunct (C1्C2) when two consonants meet without vowel (e.g., gupta, bhatt, satya, vidya, swati, shakti)
              pushState(afterPatIdx, {
                text: st.text + '्' + dev,
                cost: st.cost + c + 0.05,
                lastWasConsonant: true,
                lastRomanVowel: false
              });
              // Secondary: full consonant C1 + C2 (for shorthand typing like 'kml' -> कमल)
              pushState(afterPatIdx, {
                text: st.text + dev,
                cost: st.cost + c + 0.55,
                lastWasConsonant: true,
                lastRomanVowel: false
              });
            } else {
              // Normal consonant placement
              pushState(afterPatIdx, {
                text: st.text + dev,
                cost: st.cost + c,
                lastWasConsonant: true,
                lastRomanVowel: false
              });

              // Also allow explicit half consonant before another consonant (if not already handled)
              if (followedByConsonant && !dev.includes('्') && !dev.includes('ं')) {
                pushState(afterPatIdx, {
                  text: st.text + dev + '्',
                  cost: st.cost + c + 0.3,
                  lastWasConsonant: false,
                  lastRomanVowel: false
                });
              }
            }
          }
          // Stop after the longest matching pattern (except allow single-char fallback for 'th'/'sh'/'ch'/'kh'/'gh'/'ph' only when needed? No, 'sh'/'th'/'ch' digraphs are atomic unless separated by vowel, except 'nh'/'mh'/'rh' which might be n+h)
          if (pat.length >= 2 && !['nh', 'mh', 'gn', 'ng'].includes(pat.toLowerCase())) {
            break;
          }
        }
      }

      // Fallback for non-Roman characters (digits/symbols inside token)
      if (!matchedAnyConsonant && !isVowelChar(ch) && !/^[A-Za-z]$/.test(ch)) {
        pushState(i + 1, {
          text: st.text + ch,
          cost: st.cost + 0.1,
          lastWasConsonant: false,
          lastRomanVowel: false
        });
      }
    }
  }

  const finalLayer = layers.get(n) || [];
  const uniqueFinal = new Map<string, number>();
  for (const st of finalLayer) {
    // Clean trailing orphan halant unless it's the only candidate
    let cleaned = st.text;
    if (cleaned.endsWith('्') && cleaned.length > 1) {
      cleaned = cleaned.slice(0, -1);
    }
    if (!cleaned) continue;
    const prevCost = uniqueFinal.get(cleaned);
    if (prevCost === undefined || st.cost < prevCost) {
      uniqueFinal.set(cleaned, st.cost);
    }
  }

  const sorted = Array.from(uniqueFinal.entries())
    .sort((a, b) => a[1] - b[1])
    .map(([txt]) => txt)
    .slice(0, maxResults);

  if (beamResultCache.size >= 3000) {
    const first = beamResultCache.keys().next().value;
    if (first) beamResultCache.delete(first);
  }
  beamResultCache.set(cacheKey, sorted);
  return sorted;
}

// Real-time Phonetic Transliteration Engine (Single Word)
export function transliterateWordToHindi(word: string): string {
  if (!word) return '';
  const trimmed = word.trim();
  if (!trimmed) return word;
  const lower = trimmed.toLowerCase();

  const hasExplicitRetroflex = /[TDN]|Th|Dh|Sh/.test(trimmed);
  if (!hasExplicitRetroflex && COMMON_HINDI_DICTIONARY[lower]) {
    return formatCleanDevanagariConjuncts(COMMON_HINDI_DICTIONARY[lower]);
  }

  const candidates = runPhoneticBeamSearch(trimmed, 1);
  return formatCleanDevanagariConjuncts(candidates[0] || trimmed);
}

// Convert an entire string containing English words into Hindi
export function transliterateTextToHindi(text: string): string {
  if (!text) return '';
  return formatCleanDevanagariConjuncts(
    text.replace(/[A-Za-z]+/g, (match) => transliterateWordToHindi(match))
  );
}

// Google Hindi Input Tool style ranked suggestions (0ms offline matrix + matra/consonant variants)
export function generateHindiVariations(engWord: string, defaultHindi?: string): string[] {
  if (!engWord) return [];
  const trimmed = engWord.trim();
  if (!trimmed) return [];
  const lower = trimmed.toLowerCase();
  const list: string[] = [];

  const add = (token: string) => {
    if (token && typeof token === 'string') {
      const t = formatCleanDevanagariConjuncts(token).trim();
      if (t && !list.includes(t)) {
        list.push(t);
      }
    }
  };

  // 1. Dictionary entry (highest priority when exact match and no explicit retroflex override)
  const hasExplicitRetroflex = /[TDN]|Th|Dh|Sh/.test(trimmed);
  if (!hasExplicitRetroflex && COMMON_HINDI_DICTIONARY[lower]) {
    add(COMMON_HINDI_DICTIONARY[lower]);
  }

  // 2. Explicit default if provided
  if (defaultHindi) {
    add(defaultHindi);
  }

  // 3. Phonetic lattice beam search candidates (all matra, halant, reph, anusvara, dental/retroflex combinations)
  const beamCandidates = runPhoneticBeamSearch(trimmed, 10);
  for (const cand of beamCandidates) {
    add(cand);
  }

  // 4. Dictionary entry even if retroflex override existed (as alternate)
  if (COMMON_HINDI_DICTIONARY[lower]) {
    add(COMMON_HINDI_DICTIONARY[lower]);
  }

  // 5. Targeted matra/sibilant/nukta variations on top candidate if list is still short
  const primary = list[0];
  if (primary && list.length < 7) {
    if (primary.endsWith('ा')) add(primary.slice(0, -1));
    else if (primary.length <= 5 && !/[ािीुूेैोौृंँ]$/.test(primary)) add(primary + 'ा');
    if (primary.includes('ि')) add(primary.replace(/ि/g, 'ी'));
    if (primary.includes('ी')) add(primary.replace(/ी/g, 'ि'));
    if (primary.includes('ु')) add(primary.replace(/ु/g, 'ू'));
    if (primary.includes('ू')) add(primary.replace(/ू/g, 'ु'));
    if (primary.includes('श')) add(primary.replace(/श/g, 'ष'));
    if (primary.includes('स')) add(primary.replace(/स/g, 'श'));
    if (primary.includes('ं')) add(primary.replace(/ं/g, 'ँ'));
  }

  // Keep up to 7 Devanagari candidates (leaving slot 8 for the verbatim English word)
  const hindiOnly = list.filter((w) => w !== trimmed).slice(0, 7);
  hindiOnly.push(trimmed);
  return hindiOnly;
}

// Client-side cache for Google Hindi Input Tools API responses
const googleInputToolsCache = new Map<string, string[]>();

async function fetchGoogleHindiInputCandidates(
  word: string,
  signal: AbortSignal
): Promise<string[]> {
  const key = word.trim();
  if (!key || key.length > 48 || !/^[A-Za-z]+$/.test(key)) return [];

  const cached = googleInputToolsCache.get(key);
  if (cached) return cached;

  // 1. Try local backend proxy (/api/hindi-translit) first for zero CORS issues & server caching
  try {
    const res = await fetch(`/api/hindi-translit?text=${encodeURIComponent(key)}&num=8`, {
      signal
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.ok && Array.isArray(json.candidates) && json.candidates.length > 0) {
        const clean = json.candidates.filter((c: unknown) => typeof c === 'string' && c.trim().length > 0);
        if (clean.length > 0) {
          if (googleInputToolsCache.size >= 3000) {
            const first = googleInputToolsCache.keys().next().value;
            if (first) googleInputToolsCache.delete(first);
          }
          googleInputToolsCache.set(key, clean);
          return clean;
        }
      }
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') return [];
  }

  // 2. Direct fallback to Google Input Tools public endpoint if proxy unavailable
  try {
    const res = await fetch(
      `https://inputtools.google.com/request?text=${encodeURIComponent(key)}&itc=hi-t-i0-und&num=8&cp=0&cs=1&ie=utf-8&oe=utf-8&app=demopage`,
      { signal }
    );
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data[0] === 'SUCCESS' && Array.isArray(data[1]?.[0]?.[1])) {
        const clean = data[1][0][1].filter((c: unknown) => typeof c === 'string' && c.trim().length > 0);
        if (clean.length > 0) {
          if (googleInputToolsCache.size >= 3000) {
            const first = googleInputToolsCache.keys().next().value;
            if (first) googleInputToolsCache.delete(first);
          }
          googleInputToolsCache.set(key, clean);
          return clean;
        }
      }
    }
  } catch {
    // Silent offline fallback
  }

  return [];
}

function mergeCandidates(googleList: string[], localList: string[], rawToken: string): string[] {
  const merged: string[] = [];
  const push = (item: string) => {
    const t = formatCleanDevanagariConjuncts(item).trim();
    if (t && t !== rawToken && !merged.includes(t)) {
      merged.push(t);
    }
  };

  for (const g of googleList) push(g);
  for (const l of localList) push(l);

  const finalHindi = merged.slice(0, 7);
  finalHindi.push(rawToken);
  return finalHindi;
}

// Find the active Roman/English word token touching the cursor
function extractActiveRomanToken(
  text: string,
  cursorPos: number
): { token: string; start: number; end: number } | null {
  if (!text || cursorPos < 0) return null;
  const clamped = Math.min(cursorPos, text.length);

  let start = clamped;
  while (start > 0 && /[A-Za-z]/.test(text[start - 1])) {
    start--;
  }

  let end = clamped;
  while (end < text.length && /[A-Za-z]/.test(text[end])) {
    end++;
  }

  const token = text.slice(start, end);
  if (!token || !/^[A-Za-z]+$/.test(token)) {
    return null;
  }

  // Avoid triggering Hindi suggestions inside alphanumeric IDs/classes like 10A, 12th, PEN123
  if ((start > 0 && /\d/.test(text[start - 1])) || (end < text.length && /\d/.test(text[end]))) {
    return null;
  }

  return { token, start, end };
}

interface HindiTranslitInputProps {
  id?: string;
  value: string;
  onChange: (val: string) => void;
  className?: string;
  placeholder?: string;
  error?: boolean;
  list?: string;
  maxLength?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  required?: boolean;
  dataGuide?: string;
  unstyled?: boolean;
  autoCommitOnBlur?: boolean;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onFocus?: (e: React.FocusEvent<HTMLInputElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
}

interface PopupCoords {
  left: number;
  top: number;
  width: number;
  openAbove: boolean;
}

function HindiTranslitInputComponent({
  id,
  value,
  onChange,
  className = '',
  placeholder = '',
  error = false,
  list,
  maxLength,
  autoFocus,
  disabled,
  required,
  dataGuide,
  unstyled = false,
  autoCommitOnBlur = true,
  inputRef: externalInputRef,
  onKeyDown: onKeyDownProp,
  onFocus,
  onBlur: onBlurProp
}: HindiTranslitInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const setMergedInputRef = (node: HTMLInputElement | null) => {
    inputRef.current = node;
    if (externalInputRef && 'current' in externalInputRef) {
      (externalInputRef as React.MutableRefObject<HTMLInputElement | null>).current = node;
    }
  };
  const activeRangeRef = useRef<{ token: string; start: number; end: number } | null>(null);
  const dismissedTokenKeyRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const fetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFocusedRef = useRef<boolean>(false);

  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [activeTokenLabel, setActiveTokenLabel] = useState<string>('');
  const [popupCoords, setPopupCoords] = useState<PopupCoords | null>(null);

  const cleanupAsync = () => {
    if (fetchTimerRef.current) {
      clearTimeout(fetchTimerRef.current);
      fetchTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cleanupAsync();
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    };
  }, []);

  const updatePopupPosition = () => {
    const el = inputRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openAbove = spaceBelow < 250 && rect.top > 250;
    setPopupCoords({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 290)),
      top: openAbove ? rect.top - 6 : rect.bottom + 6,
      width: Math.max(240, Math.min(320, rect.width)),
      openAbove
    });
  };

  useLayoutEffect(() => {
    if (!showSuggestions) return;
    updatePopupPosition();
    const handleReposition = () => updatePopupPosition();
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [showSuggestions, suggestions.length, value]);

  const closeSuggestions = () => {
    cleanupAsync();
    activeRangeRef.current = null;
    setShowSuggestions(false);
    setSuggestions([]);
    setSelectedIndex(0);
    setActiveTokenLabel('');
  };

  const refreshSuggestionsForToken = (text: string, cursorPos: number) => {
    const extracted = extractActiveRomanToken(text, cursorPos);
    if (!extracted) {
      dismissedTokenKeyRef.current = null;
      closeSuggestions();
      return;
    }

    const tokenKey = `${extracted.start}:${extracted.token}`;
    if (dismissedTokenKeyRef.current === tokenKey) {
      closeSuggestions();
      return;
    }
    // User modified the word -> clear old dismissal
    dismissedTokenKeyRef.current = null;

    activeRangeRef.current = extracted;
    setActiveTokenLabel(extracted.token);

    // 1. Instant 0ms local candidates (works online & offline with zero lag)
    const localCandidates = generateHindiVariations(extracted.token);
    const cachedGoogle = googleInputToolsCache.get(extracted.token);
    const initialMerged = cachedGoogle
      ? mergeCandidates(cachedGoogle, localCandidates, extracted.token)
      : localCandidates;

    setSuggestions(initialMerged);
    setSelectedIndex(0);
    setShowSuggestions(initialMerged.length > 0);
    updatePopupPosition();

    // 2. Fetch live Google Input Tools suggestions if not already cached
    cleanupAsync();
    if (!cachedGoogle) {
      const targetToken = extracted.token;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      fetchTimerRef.current = setTimeout(async () => {
        const googleCandidates = await fetchGoogleHindiInputCandidates(targetToken, controller.signal);
        if (controller.signal.aborted) return;
        // Verify the same token is still active
        if (activeRangeRef.current?.token === targetToken && googleCandidates.length > 0) {
          const merged = mergeCandidates(googleCandidates, localCandidates, targetToken);
          setSuggestions(merged);
          setSelectedIndex((prev) => (prev < merged.length ? prev : 0));
        }
      }, 45);
    }
  };

  const commitSuggestion = (chosenText: string, appendDelimiter = '') => {
    const cleanChosen = formatCleanDevanagariConjuncts(chosenText);
    const el = inputRef.current;
    const currentVal = el ? el.value : value;
    const range = activeRangeRef.current;
    if (!range) return false;

    const { start, end, token } = range;
    if (currentVal.slice(start, end) !== token) {
      // Fallback: recompute around current cursor
      const cursor = el?.selectionStart ?? currentVal.length;
      const reExtracted = extractActiveRomanToken(currentVal, cursor);
      if (!reExtracted) {
        closeSuggestions();
        return false;
      }
      const before = formatCleanDevanagariConjuncts(currentVal.slice(0, reExtracted.start));
      const after = formatCleanDevanagariConjuncts(currentVal.slice(reExtracted.end));
      const delim = appendDelimiter && after.startsWith(appendDelimiter) ? '' : appendDelimiter;
      const finalVal = before + cleanChosen + delim + after;
      closeSuggestions();
      onChange(finalVal);
      const nextCursor = before.length + cleanChosen.length + delim.length;
      requestAnimationFrame(() => {
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.setSelectionRange(nextCursor, nextCursor);
        }
      });
      return true;
    }

    const before = formatCleanDevanagariConjuncts(currentVal.slice(0, start));
    const after = formatCleanDevanagariConjuncts(currentVal.slice(end));
    const delim = appendDelimiter && after.startsWith(appendDelimiter) ? '' : appendDelimiter;
    const finalVal = before + cleanChosen + delim + after;

    closeSuggestions();
    onChange(finalVal);

    const nextCursor = before.length + cleanChosen.length + delim.length;
    requestAnimationFrame(() => {
      if (inputRef.current && isFocusedRef.current) {
        inputRef.current.focus();
        inputRef.current.setSelectionRange(nextCursor, nextCursor);
      }
    });
    return true;
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newRawVal = e.target.value;
    const cursorPos = e.target.selectionStart ?? newRawVal.length;

    // Detect if user just typed a delimiter right after a Roman word (e.g., space or punctuation on mobile IME/keyboard)
    // Mobile virtual keyboards sometimes commit Space/Punctuation without triggering keyDown key === ' '
    if (cursorPos > 0 && activeRangeRef.current) {
      const charJustBeforeCursor = newRawVal[cursorPos - 1];
      if (charJustBeforeCursor === ' ' || /^[.,;:\-/()?!]$/.test(charJustBeforeCursor)) {
        const beforeDelim = newRawVal.slice(0, cursorPos - 1);
        const tokenBefore = extractActiveRomanToken(beforeDelim, beforeDelim.length);
        if (tokenBefore && tokenBefore.token === activeRangeRef.current.token && suggestions.length > 0) {
          const chosen = formatCleanDevanagariConjuncts(suggestions[selectedIndex] || suggestions[0]);
          const prefixClean = formatCleanDevanagariConjuncts(newRawVal.slice(0, tokenBefore.start));
          const suffixClean = formatCleanDevanagariConjuncts(newRawVal.slice(cursorPos));
          const finalVal = prefixClean + chosen + charJustBeforeCursor + suffixClean;
          closeSuggestions();
          onChange(finalVal);
          const nextCursor = prefixClean.length + chosen.length + 1;
          requestAnimationFrame(() => {
            if (inputRef.current) {
              inputRef.current.setSelectionRange(nextCursor, nextCursor);
            }
          });
          return;
        }
      }
    }

    // Format direct Devanagari keyboard input / pasted Hindi text cleanly while preserving cursor offset
    const formattedVal = formatCleanDevanagariConjuncts(newRawVal);
    if (formattedVal !== newRawVal) {
      const formattedBeforeCursor = formatCleanDevanagariConjuncts(newRawVal.slice(0, cursorPos));
      const adjustedCursor = formattedBeforeCursor.length;
      onChange(formattedVal);
      refreshSuggestionsForToken(formattedVal, adjustedCursor);
      requestAnimationFrame(() => {
        if (inputRef.current && isFocusedRef.current) {
          inputRef.current.setSelectionRange(adjustedCursor, adjustedCursor);
        }
      });
      return;
    }

    onChange(newRawVal);
    refreshSuggestionsForToken(newRawVal, cursorPos);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions || suggestions.length === 0) {
      onKeyDownProp?.(e);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % suggestions.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const chosen = suggestions[selectedIndex] || suggestions[0];
      commitSuggestion(chosen, '');
      return;
    }
    if (e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      e.stopPropagation();
      const chosen = suggestions[selectedIndex] || suggestions[0];
      commitSuggestion(chosen, ' ');
      return;
    }
    if (e.key === 'Tab') {
      // Commit active word cleanly while allowing natural Tab navigation to next field
      const chosen = suggestions[selectedIndex] || suggestions[0];
      commitSuggestion(chosen, '');
      onKeyDownProp?.(e);
      return;
    }
    if (/^[.,;:\-/()?!]$/.test(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      const chosen = suggestions[selectedIndex] || suggestions[0];
      commitSuggestion(chosen, e.key);
      return;
    }
    if (/^[1-9]$/.test(e.key)) {
      const idx = parseInt(e.key, 10) - 1;
      if (idx >= 0 && idx < suggestions.length) {
        e.preventDefault();
        e.stopPropagation();
        commitSuggestion(suggestions[idx], ' ');
        return;
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (activeRangeRef.current) {
        dismissedTokenKeyRef.current = `${activeRangeRef.current.start}:${activeRangeRef.current.token}`;
      }
      closeSuggestions();
      return;
    }

    onKeyDownProp?.(e);
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = true;
    if (blurTimerRef.current) {
      clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = false;
    const hadOpenSuggestions = showSuggestions && suggestions.length > 0 && activeRangeRef.current !== null;
    const pendingChosen = hadOpenSuggestions ? (suggestions[selectedIndex] || suggestions[0]) : null;
    const pendingRange = activeRangeRef.current;

    blurTimerRef.current = setTimeout(() => {
      if (autoCommitOnBlur && hadOpenSuggestions && pendingChosen && pendingRange) {
        const currentVal = inputRef.current ? inputRef.current.value : value;
        if (currentVal.slice(pendingRange.start, pendingRange.end) === pendingRange.token) {
          const finalVal = formatCleanDevanagariConjuncts(
            currentVal.slice(0, pendingRange.start) +
            pendingChosen +
            currentVal.slice(pendingRange.end)
          );
          onChange(finalVal);
        }
      }
      closeSuggestions();
      onBlurProp?.(e);
    }, 130);
  };

  const handleCursorSync = () => {
    if (!inputRef.current || !isFocusedRef.current) return;
    const cursorPos = inputRef.current.selectionStart ?? inputRef.current.value.length;
    const extracted = extractActiveRomanToken(inputRef.current.value, cursorPos);
    if (extracted) {
      refreshSuggestionsForToken(inputRef.current.value, cursorPos);
    } else if (showSuggestions) {
      closeSuggestions();
    }
  };

  const dropdownNode =
    showSuggestions && suggestions.length > 0 && popupCoords
      ? createPortal(
          <div
            style={{
              position: 'fixed',
              left: `${popupCoords.left}px`,
              top: popupCoords.openAbove ? undefined : `${popupCoords.top}px`,
              bottom: popupCoords.openAbove ? `${window.innerHeight - popupCoords.top}px` : undefined,
              width: `${popupCoords.width}px`,
              zIndex: 9999
            }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden text-left"
            role="listbox"
            aria-label="Google Hindi Input suggestions"
          >
            {/* Active Roman composition bar */}
            <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800/90 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 shrink-0">अ</span>
                <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 truncate">
                  {activeTokenLabel}
                </span>
              </div>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                Space · 1-{suggestions.length} · Esc
              </span>
            </div>

            {/* Numbered Google Input Tools Candidate List */}
            <div className="max-h-60 overflow-y-auto py-1 divide-y divide-slate-100/80 dark:divide-slate-800/70">
              {suggestions.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                const isEnglishFallback = idx === suggestions.length - 1 && item === activeTokenLabel;
                return (
                  <button
                    key={`${item}_${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitSuggestion(item, isEnglishFallback ? '' : ' ');
                    }}
                    className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer select-none ${
                      isSelected
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-4 h-4 rounded text-[10px] font-mono font-bold flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <span className={`text-sm font-semibold truncate ${isEnglishFallback ? 'font-mono text-xs' : 'font-hindi'}`}>
                        {item}
                      </span>
                    </div>
                    {isEnglishFallback && (
                      <span
                        className={`text-[10px] shrink-0 ${
                          isSelected ? 'text-blue-100' : 'text-slate-400'
                        }`}
                      >
                        English
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="relative w-full">
      <input
        ref={setMergedInputRef}
        id={id}
        type="text"
        lang="hi"
        list={showSuggestions ? undefined : list}
        autoComplete="off"
        maxLength={maxLength}
        autoFocus={autoFocus}
        disabled={disabled}
        required={required}
        value={value}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClick={handleCursorSync}
        onKeyUp={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
            handleCursorSync();
          }
        }}
        className={`${unstyled ? '' : 'input-3d font-hindi'} ${error ? 'border-red-500' : ''} ${className}`}
        placeholder={placeholder}
        data-guide={dataGuide}
      />
      {dropdownNode}
    </div>
  );
}

export default React.memo(HindiTranslitInputComponent);
