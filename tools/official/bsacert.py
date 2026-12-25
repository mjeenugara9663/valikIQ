import json
b='…………'
A=['[See section 63(4)(c)]','CERTIFICATE','PART A','(To be filled by the Party)',
f'I, {b} (Name), Son/daughter/spouse of {b} residing/employed at {b} do hereby solemnly affirm and sincerely state and submit as follows:—',
'I have produced electronic record/output of the digital record taken from the following device/digital record source (tick mark):—',
'☐ Computer / Storage Media  ☐ DVR  ☐ Mobile  ☐ Flash Drive  ☐ CD/DVD  ☐ Server  ☐ Cloud  ☐ Other',f'Other: {b}',f'Make & Model: {b} Color: {b}',f'Serial Number: {b}',f'IMEI/UIN/UID/MAC/Cloud ID {b} (as applicable)',
f'and any other relevant information, if any, about the device/digital record {b} (specify).',
'The digital device or the digital record source was under the lawful control for regularly creating, storing or processing information for the purposes of carrying out regular activities and during this period, the computer or the communication device was working properly and the relevant information was regularly fed into the computer during the ordinary course of business. If the computer/digital device at any point of time was not working properly or out of operation, then it has not affected the electronic/digital record or its accuracy. The digital device or the source of the digital record is:—',
'☐ Owned  ☐ Maintained  ☐ Managed  ☐ Operated','by me (select as applicable).',
f'I state that the HASH value/s of the electronic/digital record/s is {b}, obtained through the following algorithm:—','☐ SHA1:','☐ SHA256:','☐ MD5:',f'☐ Other {b} (Legally acceptable standard)','(Hash report to be enclosed with the certificate)','(Name and signature)',f'Date (DD/MM/YYYY): {b}',f'Time (IST): {b} hours (In 24 hours format)',f'Place: {b}']
B=['PART B','(To be filled by the Expert)',A[4],'The produced electronic record/output of the digital record are obtained from the following device/digital record source (tick mark):—']+A[6:12]+A[15:21]+['(Name, designation and signature)']+A[22:]
import re,subprocess
t=subprocess.run(['pdftotext','-raw','-f','46','-l','47','/mnt/user-data/uploads/GazetteBSA2023.pdf','-'],capture_output=True,text=True).stdout
N=lambda t:re.sub(r'[^a-z0-9]','',t.lower())
pa,pb=t.split('SEC. 1] THE GAZETTE')
pa=pa[:pa.index('46 THE GAZETTE')]; pb=pb[pb.index('PART B'):pb.index('DIWAKAR')]
print(N(' '.join(A))==N(pa.split('SCHEDULE')[1]), N(' '.join(B))==N(pb)); 
json.dump([A,B],open('cert.json','w'),ensure_ascii=False)
