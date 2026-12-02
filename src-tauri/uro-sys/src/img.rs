//! Pictures Uro caches (character portraits, perk and item icons): only real PNG, JPEG or WebP files.

pub fn mime(b: &[u8]) -> Option<&'static str> {
    if b.len() <= 64 {
        return None;
    }
    if b.starts_with(&[0x89, b'P', b'N', b'G']) {
        Some("image/png")
    } else if b.starts_with(&[0xff, 0xd8, 0xff]) {
        Some("image/jpeg")
    } else if b.starts_with(b"RIFF") && &b[8..12] == b"WEBP" {
        Some("image/webp")
    } else {
        None
    }
}

pub fn data_url(b: &[u8]) -> Option<String> {
    mime(b).map(|m| format!("data:{m};base64,{}", crate::b64::encode(b)))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn knows_pictures() {
        let mut png = vec![0x89, b'P', b'N', b'G'];
        png.resize(100, 7);
        assert_eq!(mime(&png), Some("image/png"));
        assert!(data_url(&png).unwrap().starts_with("data:image/png;base64,iVBORw"));
        let mut html = b"<html><body>".to_vec();
        html.resize(100, b' ');
        assert_eq!(mime(&html), None);
        assert_eq!(mime(&png[..10]), None, "too small to be a picture");
        let mut webp = b"RIFF\0\0\0\0WEBPVP8 ".to_vec();
        webp.resize(100, 0);
        assert_eq!(mime(&webp), Some("image/webp"));
    }
}
