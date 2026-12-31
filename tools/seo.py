"""Search titles and descriptions, page by page, and the structured data (JSON-LD). Run inside build_website.py.

Titles stay under about 65 characters, so Google shows them whole, and start with what people search for.
Descriptions stay under about 160.
"""
S = f' | {BRANCH}'
SEO = {
    'index.html': (f'{BRANCH}: CPE events, seminars, CA courses', 'Official website of ICAI Bengaluru Branch (SIRC). CPE seminars, study circles, ITT, Orientation and MCS courses for CAs and CA students in Bengaluru (Bangalore).'),
    'about.html': ('About the branch, since 1962' + S, 'Set up in 1962, ICAI Bengaluru Branch (SIRC) is the largest branch of ICAI. Read its story, what it does for CAs and students, and where its three centres are.'),
    'committee.html': (f'Managing Committee {D["home"]["term"]}' + S, f'Chairperson, Vice-Chairman, Secretary, Treasurer and members of the Managing Committee of ICAI Bengaluru Branch (SIRC) for {D["home"]["term"]}.'),
    'roll-of-honour.html': ('Past Chairmen and Secretaries' + S, 'Roll of Honour: every Chairman and Secretary of ICAI Bengaluru Branch (SIRC) since 1962. Search by name or year.'),
    'chairperson.html': ("Chairperson's message" + S, f'Message to members from CA. {D["chairperson"]["name"]}, {D["chairperson"]["role"]}, ICAI Bengaluru Branch (SIRC).'),
    'media.html': ('In the news' + S, 'ICAI Bengaluru Branch (SIRC) in the press: newspaper clippings from Deccan Herald, Times of India and more.'),
    'gallery.html': ('Photo gallery' + S, 'Photos from seminars, conferences, national visits and celebrations at ICAI Bengaluru Branch (SIRC).'),
    'updates-subscription.html': ('UPDATES e-subscription for members' + S, 'Members of ICAI Bengaluru Branch (SIRC) can subscribe to branch updates by email, or update their mobile number, email and address.'),
    'newsletter-reader.html': ('Newsletter book view' + S, 'Read the newsletters of ICAI Bengaluru Branch (SIRC) as a book, page by page.'),
    'member-events.html': ('CPE events and seminars in Bengaluru' + S, 'Upcoming CPE seminars, study circle meetings and workshops for Chartered Accountants in Bengaluru. Dates, venues, CPE hours and online registration.'),
    'student-events.html': ('CA student events in Bengaluru' + S, 'Upcoming SICASA seminars, conferences and programmes for CA students in Bengaluru, with dates, venues and online registration.'),
    'mdp.html': ('Management Development Programmes' + S, 'Open and in-house finance and management programmes for executives of companies, PSUs and government bodies, run by ICAI Bengaluru Branch (SIRC).'),
    'fnfe.html': ('Finance for Non-Finance Executives' + S, 'Weekend course on accounts and finance for engineers, doctors, HR staff and entrepreneurs, at ICAI Bhawan, Vasanth Nagar, Bengaluru.'),
    'member-courses.html': ('Certificate courses for CAs' + S, 'ICAI certificate and post qualification courses for Chartered Accountants, from forensic accounting and FEMA to insurance and international taxation.'),
    'payment-terms.html': ('E-payment terms' + S, 'Terms and conditions for paying online for events and courses of ICAI Bengaluru Branch (SIRC).'),
    'privacy-policy.html': ('Privacy policy' + S, 'How ICAI Bengaluru Branch (SIRC) collects, uses and protects the details of people who use this website.'),
    'cancellation-policy.html': ('Cancellation policy' + S, 'When ICAI Bengaluru Branch (SIRC) can cancel an event or course registration, and what happens to the fee.'),
    'refund-policy.html': ('Refund policy' + S, 'How refunds work for event and course fees paid online to ICAI Bengaluru Branch (SIRC).'),
    'sicasa.html': ('SICASA Bengaluru' + S, f'SICASA, the students wing of SIRC of ICAI, at the Bengaluru Branch: what it organises for CA students and the {D["home"]["term"]} committee.'),
    'sicasa-message.html': ("SICASA Chairman's message" + S, f'Message to CA students from CA. {D["sicasaChairman"]["name"]}, Chairman of SICASA at ICAI Bengaluru Branch (SIRC).'),
    'sicasa-newsletters.html': ('SICASA newsletters' + S, 'Read and download SICASA newsletters for CA students from ICAI Bengaluru Branch (SIRC).'),
    'itt.html': ('ITT course in Bengaluru (ICITSS)' + S, f'ICITSS Information Technology Training for CA students at Vasanth Nagar and Basavanagudi: 15 working days, Rs. {D["fees"]["itt"]}. Batches, exams and certificate.'),
    'itt-registration.html': ('ITT registration, fees, documents' + S, f'How to register for ICITSS ITT in Bengaluru: Cloud Campus portal, fee of Rs. {D["fees"]["itt"]}, centres and the documents to send before the batch starts.'),
    'itt-results.html': ('ITT results' + S, 'ITT module test results for CA students at ICAI Bengaluru Branch (SIRC).'),
    'itt-certificate.html': ('ITT certificate download' + S, 'How to download your ICITSS ITT certificate from the ICAI Cloud Campus portal after the course in Bengaluru.'),
    'itt-module-test.html': ('ITT module test and online exam' + S, 'ITT exam dates, instructions, passing marks, venue and study material PDFs for CA students in Bengaluru.'),
    'advanced-itt.html': ('Advanced ITT in Bengaluru (AICITSS)' + S, f'AICITSS Advanced IT course for CA Final students at Race Course Road, Bengaluru: 15 working days, Rs. {D["fees"]["ait"]}, ERP audit, Excel and databases.'),
    'ait-registration.html': ('Advanced ITT registration' + S, f'How to register for AICITSS Advanced ITT in Bengaluru: Cloud Campus portal, fee of Rs. {D["fees"]["ait"]}, seats and class details.'),
    'ait-retest.html': ('Advanced ITT exam and re-test' + S, 'Who takes the AICITSS Advanced ITT test, how it is held, and the link to the ICAI exam portal for the re-test.'),
    'ait-certificate.html': ('Advanced ITT certificate' + S, 'How to download your AICITSS Advanced ITT certificate from the ICAI Cloud Campus portal after the course in Bengaluru.'),
    'orientation.html': ('ICITSS Orientation Course' + S, f'15 day ICITSS Orientation Course (OC) for CA students in Bengaluru: eligibility, timings, fee of Rs. {D["fees"]["orientation"]}, exemptions and registration.'),
    'mcs.html': ('MCS course in Bengaluru (formerly GMCS)' + S, f'Management and Communication Skills (MCS) course of Advanced ICITSS, formerly GMCS, for CA students in Bengaluru: eligibility, schedule, fee of Rs. {D["fees"]["gmcs"]} and forms.'),
    'newsletters.html': ('Branch newsletters (PDF)' + S, 'Read and download the monthly newsletter of ICAI Bengaluru Branch (SIRC): professional articles, branch news and upcoming CPE programmes.'),
    'background-materials.html': ('Seminar background materials' + S, 'Notes and presentations from CPE seminars at ICAI Bengaluru Branch (SIRC): Union Budget, FEMA, transfer pricing, standards on auditing and more.'),
    'annual-reports.html': ('Annual reports' + S, 'Annual reports and financial statements of ICAI Bengaluru Branch (SIRC).'),
    'activity-reports.html': ('Activity reports' + S, 'Yearly activity reports of ICAI Bengaluru Branch (SIRC).'),
    'icai-tube.html': ('CA seminar videos, ICAI Tube' + S, 'Watch recorded seminars, workshops and study circle meetings on GST, direct tax and international taxation from ICAI Bengaluru Branch (SIRC).'),
    'live-tv.html': ('Live TV' + S, 'Watch programmes of ICAI Bengaluru Branch (SIRC) live and send questions to the speakers.'),
    'contact.html': ('Contact, address and phone' + S, 'ICAI Bhawan, 16/O Millers Tank Bed Area, Vasanth Nagar, Bengaluru 560052. Phone 080 4394 4868. Maps for all three centres in the city.'),
    'branch-contacts.html': ('Department phone numbers' + S, 'Phone numbers and emails for ITT, Orientation, MCS, events, SICASA, accounts and other departments of ICAI Bengaluru Branch (SIRC).'),
    '404.html': ('Page not found' + S, 'This page is not on the new website.'),
}

# Kept out of Google: students' names and marks, and a page that has no message yet.
NOINDEX = {'404.html', 'itt-results.html', 'newsletter-reader.html'} | (set() if D['sicasaChairman'].get('message', '').strip() else {'sicasa-message.html'})


def page_url(name):
    return SITE_URL + '/' + ('' if name == 'index.html' else name[:-5])


ORG = SITE_URL + '/#branch'


def place(name, street, code, phone):
    return {'@type': 'Place', 'name': name, 'telephone': phone, 'address': {'@type': 'PostalAddress', 'streetAddress': street, 'addressLocality': 'Bengaluru', 'addressRegion': 'Karnataka', 'postalCode': code, 'addressCountry': 'IN'}}


CENTRE_PLACES = {
    'vn': place('ICAI Bhawan, Vasanth Nagar', '16/O Millers Tank Bed Area, Vasanth Nagar', '560052', '+91-80-4394-4868'),
    'bg': place('South Centre, Basavanagudi', 'Sanjay Towers, 216 Subbarama Chetty Road, Basavanagudi', '560004', '+91-80-2662-1434'),
    'rc': place('Race Course Road Centre', '29/1 Race Course Road, Gandhi Nagar', '560002', '+91-80-4092-9607'),
}


def org():
    return {
        '@type': 'Organization', '@id': ORG, 'name': BRANCH,
        # Other names people search for. Only search engines read these.
        'alternateName': ['ICAI Bengaluru', 'ICAI Bangalore', 'Bengaluru Branch of SIRC of ICAI', 'Bangalore Branch of SIRC of ICAI'],
        'url': SITE_URL + '/', 'logo': {'@type': 'ImageObject', 'url': SITE_URL + '/img/icai-emblem.png', 'width': 181, 'height': 176}, 'image': SITE_URL + '/img/share.jpg',
        'foundingDate': '1962-04-01', 'telephone': '+91-80-4394-4868', 'email': 'bangalore@icai.org', 'address': CENTRE_PLACES['vn']['address'],
        'location': list(CENTRE_PLACES.values()), 'areaServed': {'@type': 'City', 'name': 'Bengaluru'},
        'parentOrganization': {'@type': 'Organization', 'name': INST, 'url': 'https://www.icai.org/'},
        'sameAs': ['https://bengaluru.icai.org/', 'https://www.facebook.com/bangaloreicai/', 'https://www.youtube.com/channel/UC3P24xZySPcyEz3YJmw3qQQ'],
    }


COURSE_LD = {
    'itt.html': ('Information Technology Training (ITT), ICITSS', 'itt', ('vn', 'bg')),
    'advanced-itt.html': ('Advanced Information Technology Training, AICITSS', 'ait', ('rc',)),
    'orientation.html': ('ICITSS Orientation Course', 'orientation', ('vn',)),
    'mcs.html': ('Management and Communication Skills (MCS)', 'gmcs', ('vn',)),
}


def json_ld(name, crumbs):
    """Facts for search engines. It is data, not a script that runs, so the security rules allow it."""
    g = []
    if name == 'index.html':
        g += [org(), {'@type': 'WebSite', '@id': SITE_URL + '/#website', 'url': SITE_URL + '/', 'name': BRANCH, 'alternateName': ['ICAI Bengaluru', 'ICAI Bangalore'], 'inLanguage': 'en-IN', 'publisher': {'@id': ORG}}]
    elif name in ('about.html', 'contact.html'):
        g.append({'@type': 'AboutPage' if name == 'about.html' else 'ContactPage', 'url': page_url(name), 'name': SEO[name][0], 'mainEntity': org()})
    if name in COURSE_LD:
        title, fee, centres = COURSE_LD[name]
        g.append({'@type': 'Course', 'name': title, 'description': SEO[name][1], 'url': page_url(name), 'inLanguage': 'en', 'provider': {'@type': 'Organization', '@id': ORG, 'name': BRANCH, 'url': SITE_URL + '/'},
                  'offers': {'@type': 'Offer', 'category': 'Paid', 'price': digits(D['fees'][fee]), 'priceCurrency': 'INR'},
                  'hasCourseInstance': [{'@type': 'CourseInstance', 'courseMode': 'Onsite', 'courseSchedule': {'@type': 'Schedule', 'repeatFrequency': 'Daily', 'repeatCount': 15}, 'location': CENTRE_PLACES[c]} for c in centres]})
    if DOCS_LD:
        # Documents on this page that have a summary from the admin. The same title and summary are shown on the page.
        g.append({'@type': 'ItemList', 'itemListElement': [{'@type': 'ListItem', 'position': i, 'item': d} for i, d in enumerate(DOCS_LD, 1)]})
    trail = [('Home', 'index.html')] + [(t, h) for t, h in crumbs[:-1] if h] + [(crumbs[-1][0], name)] if crumbs else []
    if trail:
        g.append({'@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i, 'name': t, 'item': page_url(h)} for i, (t, h) in enumerate(trail, 1)]})
    if not g or name in NOINDEX:
        return ''
    return '<script type="application/ld+json">' + json.dumps({'@context': 'https://schema.org', '@graph': g}, ensure_ascii=False).replace('<', '\\u003c') + '</script>\n'
