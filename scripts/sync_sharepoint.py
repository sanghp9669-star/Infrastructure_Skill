#!/usr/bin/env python3
import sys
import os
import json
import hashlib
import datetime
import urllib.request
import http.cookiejar
import zipfile
import xml.etree.ElementTree as ET
import io
import re

DEFAULT_URL = 'https://viendatvidaco-my.sharepoint.com/:x:/g/personal/sanghp_viendat_com/IQB36SrdN_ydQreldzHIPv0_AZRCQAFKmucHJgqTLElvuoI?download=1'
STATE_FILE = 'data/sync_state.json'
CURRENT_SKILLS_FILE = 'data/skills_current.json'


def get_timestamp():
    return datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')


def load_state():
    if os.path.exists(STATE_FILE):
        try:
            with open(STATE_FILE, 'r', encoding='utf-8') as f:
                return json.load(f)
        except Exception:
            pass
    return {
        'url': DEFAULT_URL,
        'lastChecksum': '',
        'lastCheckTime': '',
        'lastSyncTime': '',
        'status': 'idle',
        'history': []
    }


def save_state(state):
    os.makedirs('data', exist_ok=True)
    with open(STATE_FILE, 'w', encoding='utf-8') as f:
        json.dump(state, f, ensure_ascii=False, indent=2)


def normalize_sharepoint_url(url):
    if not url:
        return url
    clean_url = url.strip()
    if ('sharepoint.com' in clean_url or 'onedrive' in clean_url) and 'download=1' not in clean_url:
        if '?' in clean_url:
            clean_url += '&download=1'
        else:
            clean_url += '?download=1'
    return clean_url


def download_excel(url):
    clean_url = normalize_sharepoint_url(url)
    cj = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    opener.addheaders = [
        ('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')
    ]
    with opener.open(clean_url, timeout=20) as resp:
        return resp.read()


def col_to_index(col_str):
    idx = 0
    for ch in col_str:
        if ch.isalpha():
            idx = idx * 26 + (ord(ch.upper()) - ord('A') + 1)
    return idx


def read_sheet_rows(z, sheet_file, shared_strings, ns):
    if sheet_file not in z.namelist():
        return {}
    s_root = ET.fromstring(z.read(sheet_file))
    rows_data = {}
    for row in s_root.findall('.//ns:row', ns):
        r_idx = int(row.attrib.get('r', 0))
        cells = {}
        for cell in row.findall('ns:c', ns):
            c_ref = cell.attrib.get('r', '')
            col_letter = ''.join([c for c in c_ref if c.isalpha()])
            t = cell.attrib.get('t')
            if t == 'inlineStr':
                val = ''.join([t_el.text or '' for t_el in cell.findall('.//ns:t', ns)])
            else:
                v = cell.find('ns:v', ns)
                val = v.text if v is not None and v.text is not None else ''
                if t == 's' and val.isdigit() and int(val) < len(shared_strings):
                    val = shared_strings[int(val)]
            if val:
                cells[col_letter] = val
        if cells:
            rows_data[r_idx] = cells
    return rows_data


def parse_competency_sheet(z, workbook_sheets, shared_strings, ns):
    """Parse actual Competency Definition rows from Sheet 2 if present in the SharePoint workbook."""
    target_sheet = None
    for name, path in workbook_sheets:
        if 'competency' in name.lower() or 'tiêu chuẩn' in name.lower() or 'mức' in name.lower():
            target_sheet = path
            break
    if not target_sheet and len(workbook_sheets) >= 2:
        target_sheet = workbook_sheets[1][1]
    if not target_sheet:
        return []

    rows_data = read_sheet_rows(z, target_sheet, shared_strings, ns)
    if not rows_data:
        return []

    row_indices = sorted(rows_data.keys())
    header_cells = rows_data[row_indices[0]]

    col_level = None
    col_name = None
    col_desc = None
    for col_letter, val in sorted(header_cells.items(), key=lambda x: col_to_index(x[0])):
        h = val.strip().lower()
        if 'level' in h or 'mức độ' in h or h == 'mức':
            col_level = col_letter
        elif 'tên' in h or 'name' in h:
            col_name = col_letter
        elif 'mô tả' in h or 'description' in h or 'tiêu chí' in h:
            col_desc = col_letter

    if not col_level:
        return []

    defs = []
    for r_idx in row_indices[1:]:
        cells = rows_data[r_idx]
        lvl = cells.get(col_level, '').strip().upper()
        if not re.match(r'^L[0-5]$', lvl):
            continue
        score = int(lvl[1])
        defs.append({
            'level': lvl,
            'name': cells.get(col_name, '').strip() if col_name else '',
            'description': cells.get(col_desc, '').strip() if col_desc else '',
            'score': score
        })
    return defs


def parse_excel_bytes(data_bytes, include_meta=False):
    ns = {'ns': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
    rel_ns = {'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}

    with zipfile.ZipFile(io.BytesIO(data_bytes)) as z:
        shared_strings = []
        if 'xl/sharedStrings.xml' in z.namelist():
            ss_root = ET.fromstring(z.read('xl/sharedStrings.xml'))
            for si in ss_root.findall('ns:si', ns):
                text = ''.join([t.text or '' for t in si.findall('.//ns:t', ns)])
                shared_strings.append(text)

        # Resolve sheet order and names from workbook.xml + rels
        workbook_sheets = []
        if 'xl/workbook.xml' in z.namelist():
            wb_root = ET.fromstring(z.read('xl/workbook.xml'))
            rels_map = {}
            if 'xl/_rels/workbook.xml.rels' in z.namelist():
                rels_root = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
                for rel in rels_root:
                    rid = rel.attrib.get('Id')
                    target = rel.attrib.get('Target', '')
                    if rid and target:
                        norm_target = target.lstrip('/')
                        if not norm_target.startswith('xl/'):
                            norm_target = f'xl/{norm_target}'
                        rels_map[rid] = norm_target
            for sheet_el in wb_root.findall('.//ns:sheet', ns):
                s_name = sheet_el.attrib.get('name', '')
                rid = sheet_el.attrib.get('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id', '')
                s_path = rels_map.get(rid)
                if s_path and s_path in z.namelist():
                    workbook_sheets.append((s_name, s_path))

        # Pick main skill matrix sheet
        sheet_file = None
        for s_name, s_path in workbook_sheets:
            if 'skill' in s_name.lower() and 'dashboard' not in s_name.lower():
                sheet_file = s_path
                break
        if not sheet_file:
            if 'xl/worksheets/sheet1.xml' in z.namelist():
                sheet_file = 'xl/worksheets/sheet1.xml'
            elif workbook_sheets:
                sheet_file = workbook_sheets[0][1]
            else:
                sheets = sorted([s for s in z.namelist() if s.startswith('xl/worksheets/sheet') and s.endswith('.xml')])
                if sheets:
                    sheet_file = sheets[0]
                else:
                    raise Exception('Không tìm thấy sheet dữ liệu trong file Excel')

        rows_data = read_sheet_rows(z, sheet_file, shared_strings, ns)
        if not rows_data:
            return ([], [], []) if include_meta else ([], [])

        row_indices = sorted(rows_data.keys())
        header_row_idx = row_indices[0]
        header_cells = rows_data[header_row_idx]

        col_domain = None
        col_skill = None
        col_owner = None
        col_backup = None
        col_sme = None
        col_evidence = None
        member_cols = {}

        for col_letter, header_val in sorted(header_cells.items(), key=lambda item: col_to_index(item[0])):
            h_clean = header_val.strip()
            h_lower = h_clean.lower()
            if not h_clean:
                continue
            if re.search(r'^(domain|phân khúc|nhóm)(\s|$)', h_lower) or h_lower in ['domain', 'phân khúc', 'nhóm kỹ năng']:
                col_domain = col_letter
            elif re.search(r'^(skill|kỹ năng|tên kỹ năng|công nghệ)(\s|$)', h_lower):
                col_skill = col_letter
            elif re.search(r'owner|chủ quản|phụ trách', h_lower):
                col_owner = col_letter
            elif re.search(r'backup|dự phòng', h_lower):
                col_backup = col_letter
            elif re.search(r'sme|expert|chuyên gia', h_lower):
                col_sme = col_letter
            elif re.search(r'evidence|cert|minh chứng|chứng chỉ', h_lower):
                col_evidence = col_letter
            elif not re.search(r'^(stt|no\.?|id|notes|ghi chú|điểm tb|avg|average|score|tổng|status|trạng thái|l2 rate|tỷ lệ)$', h_lower):
                member_cols[col_letter] = h_clean

        if not col_skill:
            raise Exception('File Excel không có cột Skill / Kỹ năng hợp lệ.')

        skills = []
        for r_idx in row_indices:
            if r_idx == header_row_idx:
                continue
            cells = rows_data[r_idx]

            domain_val = cells.get(col_domain, '').strip() if col_domain else ''
            skill_val = cells.get(col_skill, '').strip()

            if not skill_val or skill_val.lower() in ['kỹ năng', 'skill', 'tên kỹ năng']:
                continue

            # Preserve exact SharePoint values: blank cells stay '' (unrated), never coerced to L0
            ratings = {}
            for col_char, mem_name in member_cols.items():
                val = cells.get(col_char, '').strip().upper()
                if val in ['L0', 'L1', 'L2', 'L3', 'L4', 'L5']:
                    ratings[mem_name] = val
                elif val in ['0', '1', '2', '3', '4', '5']:
                    ratings[mem_name] = f'L{val}'
                else:
                    ratings[mem_name] = ''

            owner = cells.get(col_owner, '').strip() if col_owner else ''
            backup = cells.get(col_backup, '').strip() if col_backup else ''
            sme = cells.get(col_sme, '').strip() if col_sme else ''
            evidence = cells.get(col_evidence, '').strip() if col_evidence else ''

            skills.append({
                'id': len(skills) + 1,
                'domain': domain_val,
                'skill': skill_val,
                'ratings': ratings,
                'owner': owner,
                'backup': backup,
                'sme': sme,
                'evidence': evidence
            })

        comp_defs = parse_competency_sheet(z, workbook_sheets, shared_strings, ns) if include_meta else []
        if include_meta:
            return skills, list(member_cols.values()), comp_defs
        return skills, list(member_cols.values())


def parse_excel_file(file_path):
    with open(file_path, 'rb') as f:
        return parse_excel_bytes(f.read())


def extract_members_from_skills(skills_list):
    seen = set()
    ordered = []
    for s in skills_list or []:
        for m in (s.get('ratings') or {}).keys():
            clean = (m or '').strip()
            if clean and clean not in seen:
                seen.add(clean)
                ordered.append(clean)
    return ordered


def calculate_diff(new_skills, old_skills, members=None):
    if not members:
        members = extract_members_from_skills(new_skills)
    old_map = {s['skill'].strip().lower(): s for s in old_skills if s.get('skill')}
    new_map = {s['skill'].strip().lower(): s for s in new_skills if s.get('skill')}
    diffs = []

    for s in new_skills:
        name = s['skill']
        key = name.strip().lower()
        if key not in old_map:
            diffs.append({
                'skill': name,
                'domain': s['domain'],
                'type': 'added',
                'changes': [f'Kỹ năng mới được thêm từ file Excel: {name} (Domain: {s["domain"]})']
            })
        else:
            old_s = old_map[key]
            changes = []

            if (s.get('owner') or '') != (old_s.get('owner') or ''):
                changes.append(f"Owner đổi: '{old_s.get('owner') or 'Trống'}' → '{s.get('owner') or 'Trống'}'")
            if (s.get('backup') or '') != (old_s.get('backup') or ''):
                changes.append(f"Backup đổi: '{old_s.get('backup') or 'Trống'}' → '{s.get('backup') or 'Trống'}'")
            if (s.get('sme') or '') != (old_s.get('sme') or ''):
                changes.append(f"SME đổi: '{old_s.get('sme') or 'Trống'}' → '{s.get('sme') or 'Trống'}'")

            for m in members:
                new_lvl = s['ratings'].get(m, '')
                old_lvl = (old_s.get('ratings') or {}).get(m)
                if old_lvl is None:
                    if new_lvl:
                        changes.append(f"{m} (Mới): {new_lvl}")
                elif new_lvl != old_lvl:
                    changes.append(f"{m}: {old_lvl or 'Trống'} → {new_lvl or 'Trống'}")

            if changes:
                diffs.append({
                    'skill': name,
                    'domain': s['domain'],
                    'type': 'modified',
                    'changes': changes
                })

    for old_s in old_skills:
        old_name = old_s.get('skill', '')
        if old_name and old_name.strip().lower() not in new_map:
            diffs.append({
                'skill': old_name,
                'domain': old_s.get('domain', ''),
                'type': 'removed',
                'changes': [f'Kỹ năng đã bị xóa khỏi file SharePoint: {old_name}']
            })

    return diffs


def sync(target_url=None, force=False, local_file=None):
    state = load_state()
    if target_url and target_url.strip():
        state['url'] = target_url.strip()
    url = target_url or state.get('url') or DEFAULT_URL
    now = get_timestamp()
    state['lastCheckTime'] = now

    old_skills = []
    if os.path.exists(CURRENT_SKILLS_FILE):
        try:
            with open(CURRENT_SKILLS_FILE, 'r', encoding='utf-8') as cf:
                old_skills = json.load(cf)
        except Exception:
            pass

    try:
        if local_file and os.path.exists(local_file):
            with open(local_file, 'rb') as f:
                data_bytes = f.read()
            source_desc = f'File tải lên ({os.path.basename(local_file)})'
        else:
            data_bytes = download_excel(url)
            source_desc = 'SharePoint Excel Trực Tuyến'

        if len(data_bytes) < 1000 or data_bytes[:4] != b'PK\x03\x04':
            lower_sample = data_bytes[:3000].lower()
            if b'<html' in lower_sample or b'<!doctype' in lower_sample or b'sign in' in lower_sample or b'bssointerrupt' in lower_sample:
                raise Exception(
                    'Link SharePoint này yêu cầu đăng nhập tài khoản Microsoft (bị chặn bởi quyền bảo mật tổ chức). '
                    'Vui lòng chia sẻ lại link ở chế độ "Bất kỳ ai có liên kết" (Anyone with the link), '
                    'hoặc dùng tab "Nguồn File Excel Trên Máy Tính (.xlsx)" để tải trực tiếp file lên hệ thống.'
                )
            raise Exception('File tải về không đúng định dạng Excel (XLSX).')

        checksum = hashlib.md5(data_bytes).hexdigest()
        prev_checksum = state.get('lastChecksum', '')
        old_members = state.get('members') or extract_members_from_skills(old_skills)

        is_changed = (checksum != prev_checksum)

        if is_changed or force or not os.path.exists(CURRENT_SKILLS_FILE):
            parsed_skills, excel_members, comp_defs = parse_excel_bytes(data_bytes, include_meta=True)
            valid_members = set(excel_members)
            old_members_set = set(old_members)

            added_members = [m for m in excel_members if m not in old_members_set]
            removed_members = [m for m in old_members if m not in valid_members]

            with open('data/last_downloaded.xlsx', 'wb') as f:
                f.write(data_bytes)

            for s in parsed_skills:
                # Strictly preserve SharePoint values (blank stays '') and remove stale members
                s['ratings'] = {m: s['ratings'].get(m, '') for m in excel_members}
                s['owner'] = (s.get('owner') or '').strip()
                s['backup'] = (s.get('backup') or '').strip()
                s['sme'] = (s.get('sme') or '').strip()
                s['evidence'] = (s.get('evidence') or '').strip()

                if s.get('owner') and s['owner'] not in valid_members:
                    s['owner'] = ''
                if s.get('backup') and s['backup'] not in valid_members:
                    s['backup'] = ''
                if s.get('sme') and s['sme'] not in valid_members:
                    s['sme'] = ''

            diffs = calculate_diff(parsed_skills, old_skills, excel_members)

            with open(CURRENT_SKILLS_FILE, 'w', encoding='utf-8') as f:
                json.dump(parsed_skills, f, ensure_ascii=False, indent=2)

            state['lastChecksum'] = checksum
            state['lastSyncTime'] = now
            state['members'] = excel_members
            state['competencyDefinitions'] = comp_defs
            state['status'] = 'success'

            member_notes = []
            if added_members:
                member_notes.append(f"Thêm {len(added_members)} thành viên: {', '.join(added_members)}")
            if removed_members:
                member_notes.append(f"Xóa {len(removed_members)} thành viên: {', '.join(removed_members)}")
            member_summary = f" ({'; '.join(member_notes)})" if member_notes else ""

            if diffs or added_members or removed_members:
                change_msg = f'Đã kiểm tra và cập nhật {len(diffs)} thay đổi kỹ năng, {len(excel_members)} thành viên từ {source_desc}{member_summary}'
            else:
                change_msg = f'Đã xác thực toàn bộ {len(parsed_skills)} kỹ năng & {len(excel_members)} thành viên từ {source_desc} (Khớp hoàn toàn)'

            state['history'].insert(0, {
                'timestamp': now,
                'status': 'updated',
                'message': change_msg,
                'itemCount': len(parsed_skills),
                'diffCount': len(diffs)
            })
            state['history'] = state['history'][:25]
            save_state(state)

            return {
                'success': True,
                'changed': bool(diffs or added_members or removed_members or is_changed),
                'itemCount': len(parsed_skills),
                'memberCount': len(excel_members),
                'members': excel_members,
                'addedMembers': added_members,
                'removedMembers': removed_members,
                'competencyDefinitions': comp_defs,
                'diffCount': len(diffs),
                'diff': diffs,
                'lastChecksum': checksum,
                'lastSyncTime': now,
                'lastCheckTime': now,
                'source': source_desc,
                'message': change_msg,
                'skills': parsed_skills
            }
        else:
            state['status'] = 'unchanged'
            state['history'].insert(0, {
                'timestamp': now,
                'status': 'unchanged',
                'message': f'Kiểm tra: File Excel trùng khớp 100% (Checksum: {checksum[:8]}). Không có thay đổi mới.',
                'itemCount': len(old_skills)
            })
            state['history'] = state['history'][:25]
            save_state(state)

            return {
                'success': True,
                'changed': False,
                'diffCount': 0,
                'diff': [],
                'itemCount': len(old_skills),
                'memberCount': len(old_members),
                'members': old_members,
                'addedMembers': [],
                'removedMembers': [],
                'competencyDefinitions': state.get('competencyDefinitions', []),
                'lastChecksum': checksum,
                'lastSyncTime': state.get('lastSyncTime'),
                'lastCheckTime': now,
                'source': source_desc,
                'message': f'Đã kiểm tra tức thì: File Excel trên {source_desc} hoàn toàn trùng khớp với hệ thống web (Mã băm: {checksum[:8]}).',
                'skills': old_skills
            }

    except Exception as e:
        err_msg = str(e)
        state['status'] = 'error'
        state['lastError'] = err_msg
        state['history'].insert(0, {
            'timestamp': now,
            'status': 'error',
            'message': f'Lỗi đồng bộ: {err_msg}',
            'itemCount': 0
        })
        state['history'] = state['history'][:25]
        save_state(state)

        return {
            'success': False,
            'changed': False,
            'error': err_msg,
            'lastCheckTime': now,
            'lastSyncTime': state.get('lastSyncTime'),
            'skills': old_skills
        }


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description='Sync skills from SharePoint Excel')
    parser.add_argument('url', nargs='?', default=None, help='SharePoint Excel URL')
    parser.add_argument('--force', action='store_true', help='Force sync')
    parser.add_argument('--file', dest='local_file', default=None, help='Local file path')
    parsed_args = parser.parse_args()

    result = sync(parsed_args.url, parsed_args.force, parsed_args.local_file)
    print(json.dumps(result, ensure_ascii=False))
