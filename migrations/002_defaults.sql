-- Permissions, starting roles and starting configuration. No people and no sample bookings.
INSERT INTO permissions (id, name_en, name_ml, sort) VALUES
 ('booking.view_all','See all bookings','എല്ലാ ബുക്കിങ്ങുകളും കാണുക',10),
 ('booking.view_assigned','See bookings forwarded to them','തനിക്ക് കൈമാറിയ ബുക്കിങ്ങുകൾ കാണുക',11),
 ('booking.create','Book for a visitor or caller','സന്ദർശകനോ വിളിക്കുന്നയാൾക്കോ വേണ്ടി ബുക്ക് ചെയ്യുക',12),
 ('booking.save','Save and correct bookings','ബുക്കിങ് സേവ് ചെയ്യുക, തിരുത്തുക',13),
 ('booking.confirm','Confirm bookings','ബുക്കിങ് ഉറപ്പിക്കുക',14),
 ('booking.forward','Forward bookings','ബുക്കിങ് കൈമാറുക',15),
 ('booking.reject','Reject bookings','ബുക്കിങ് നിരസിക്കുക',16),
 ('booking.cancel','Cancel bookings','ബുക്കിങ് റദ്ദാക്കുക',17),
 ('booking.complete','Mark as completed','പൂർത്തിയായതായി രേഖപ്പെടുത്തുക',18),
 ('remarks.view','Read internal remarks','ആഭ്യന്തര കുറിപ്പുകൾ വായിക്കുക',20),
 ('remarks.add','Write internal remarks','ആഭ്യന്തര കുറിപ്പുകൾ എഴുതുക',21),
 ('reports.view','See reports and the OP register','റിപ്പോർട്ടുകളും ഒ.പി. രജിസ്റ്ററും കാണുക',30),
 ('reports.export','Export reports as PDF and Excel','റിപ്പോർട്ടുകൾ PDF, Excel ആയി എടുക്കുക',31),
 ('public.assist','Verify an owner''s mobile number and give reset codes','ഉടമയുടെ മൊബൈൽ നമ്പർ സ്ഥിരീകരിക്കുക, റീസെറ്റ് കോഡ് നൽകുക',40),
 ('security.view','See login activity (limited)','ലോഗിൻ വിവരങ്ങൾ കാണുക (പരിമിതം)',50),
 ('clinical.register','Treatment records: register animals and print OP tickets','ചികിത്സാ രേഖ: മൃഗ രജിസ്ട്രേഷൻ, ഒ.പി. ടിക്കറ്റ്',60),
 ('clinical.consult','Treatment records: consultation and prescription','ചികിത്സാ രേഖ: പരിശോധന, കുറിപ്പടി',61),
 ('clinical.admin','Treatment records: reports, settings and audit','ചികിത്സാ രേഖ: റിപ്പോർട്ട്, ക്രമീകരണം, ഓഡിറ്റ്',62);
INSERT INTO roles (id, name_en, name_ml, is_system) VALUES
 ('super_admin','Super Administrator','സൂപ്പർ അഡ്മിനിസ്ട്രേറ്റർ',true),
 ('veterinary_officer','Veterinary Officer','വെറ്ററിനറി ഓഫീസർ',false),
 ('veterinary_surgeon','Veterinary Surgeon','വെറ്ററിനറി സർജൻ',false),
 ('veterinary_assistant','Veterinary Assistant','വെറ്ററിനറി അസിസ്റ്റന്റ്',false),
 ('reception','Hospital Reception Staff','റിസപ്ഷൻ ജീവനക്കാർ',false),
 ('op_operator','OP Booking Operator','ഒ.പി. ബുക്കിങ് ഓപ്പറേറ്റർ',false),
 ('data_entry','Data Entry Operator','ഡാറ്റാ എൻട്രി ഓപ്പറേറ്റർ',false),
 ('admin_officer','Administrative Officer','അഡ്മിനിസ്ട്രേറ്റീവ് ഓഫീസർ',false);
INSERT INTO role_permissions SELECT r, p FROM (VALUES
 ('veterinary_officer', ARRAY['booking.view_all','booking.create','booking.save','booking.confirm','booking.forward','booking.reject','booking.cancel','booking.complete','remarks.view','remarks.add','reports.view','reports.export','public.assist','clinical.register','clinical.consult','clinical.admin']),
 ('veterinary_surgeon', ARRAY['booking.view_all','booking.save','booking.confirm','booking.forward','booking.complete','remarks.view','remarks.add','reports.view','clinical.consult']),
 ('veterinary_assistant', ARRAY['booking.view_assigned','booking.save','booking.forward','booking.complete','remarks.view','remarks.add']),
 ('reception', ARRAY['booking.view_all','booking.create','booking.save','booking.confirm','booking.forward','booking.cancel','remarks.view','remarks.add','reports.view','public.assist','clinical.register']),
 ('op_operator', ARRAY['booking.view_all','booking.create','booking.save','booking.confirm','booking.forward','booking.reject','booking.cancel','remarks.view','remarks.add','public.assist']),
 ('data_entry', ARRAY['booking.view_assigned','booking.create','booking.save']),
 ('admin_officer', ARRAY['booking.view_all','booking.forward','remarks.view','remarks.add','reports.view','reports.export','security.view'])
) x(r, ps), unnest(ps) p;
INSERT INTO hospital_settings (key, value) VALUES
 ('profile', '{"name":"Puzhathi Veterinary Clinic","nameMl":"പുഴാതി വെറ്ററിനറി ക്ലിനിക്","address":"","phone":"","whatsapp":"","email":"","doctorName":"","doctorQualification":"","doctorRegNo":"","emergencyNote":"","mapQuery":"Puzhathi, Kannur, Kerala, India","notice":"","hours":""}'),
 ('booking', '{"publicOpen":false,"suspended":false,"suspendMessageEn":"","suspendMessageMl":"","workingDays":[1,2,3,4,5,6],"open":"09:00","close":"13:00","slotMinutes":15,"maxPerDay":40,"maxPerSlot":2,"advanceDays":14,"minNoticeHours":2,"cancelHours":2,"maxActivePerUser":3}');
INSERT INTO system_configurations (key, value) VALUES
 ('accounts', '{"publicRegistration":true,"mobileVerification":"otp","publicSessionMinutes":60,"staffSessionMinutes":30,"adminSessionMinutes":15,"staffMfa":true,"rememberDevice":true}'),
 ('notifications', '{"website":true,"email":false,"sms":false,"whatsapp":false,"pendingReminderHours":12,"dailySummaryTime":"08:00"}'),
 ('backup', '{"enabled":true,"time":"01:30","weeklyDay":0,"keepDaily":30,"keepWeekly":12,"keepMonthly":12,"keepManual":10}'),
 ('retention', '{"loginEventDays":180,"notificationDays":180}');
