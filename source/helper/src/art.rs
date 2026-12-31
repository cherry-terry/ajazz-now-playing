//! Album covers: any size and shape in, a 144x144 JPEG out.
use image::{codecs::jpeg::JpegEncoder, imageops, DynamicImage, GenericImageView, RgbImage};

/// The Spotify app pads the cover to 300x300 and puts its logo below it. Cut the cover out.
fn spotify_padding(img: &DynamicImage) -> bool {
    if img.dimensions() != (300, 300) { return false; }
    let p = img.get_pixel(2, 2).0;
    let same = |x: u32, y: u32| { let q = img.get_pixel(x, y).0; (0..4).all(|i| p[i].abs_diff(q[i]) < 14) };
    (0..300).step_by(10).all(|y| same(4, y) && same(24, y) && same(276, y) && same(295, y))
}

pub fn cover(bytes: &[u8], spotify: bool) -> Option<Vec<u8>> {
    let mut img = image::load_from_memory(bytes).ok()?;
    if spotify && spotify_padding(&img) { img = img.crop_imm(33, 0, 234, 234); }
    let (w, h) = img.dimensions();
    let s = w.min(h);
    if s == 0 { return None; }
    let small = img.crop_imm((w - s) / 2, (h - s) / 2, s, s).resize_exact(144, 144, imageops::FilterType::Triangle).to_rgba8();
    let mut rgb = RgbImage::new(144, 144); // see-through covers are laid on black
    for (x, y, p) in small.enumerate_pixels() {
        let a = p[3] as u32;
        rgb.put_pixel(x, y, image::Rgb([0, 1, 2].map(|i| (p[i] as u32 * a / 255) as u8)));
    }
    let mut out = Vec::new();
    JpegEncoder::new_with_quality(&mut out, 84).encode_image(&rgb).ok()?;
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn png(img: image::RgbaImage) -> Vec<u8> { let mut c = std::io::Cursor::new(Vec::new()); img.write_to(&mut c, image::ImageFormat::Png).unwrap(); c.into_inner() }
    fn at(j: &[u8], x: u32, y: u32) -> [u8; 3] { image::load_from_memory(j).unwrap().to_rgb8().get_pixel(x, y).0 }
    #[test] fn wide_picture_is_cut_in_the_middle() {
        let i = image::RgbaImage::from_fn(320, 180, |x, _| if (70..250).contains(&x) { image::Rgba([250, 0, 0, 255]) } else { image::Rgba([0, 0, 250, 255]) });
        let j = cover(&png(i), false).unwrap(); assert!(at(&j, 2, 70)[0] > 200 && at(&j, 141, 70)[0] > 200);
    }
    #[test] fn spotify_logo_is_cut_off() {
        let i = image::RgbaImage::from_fn(300, 300, |x, y| if (33..267).contains(&x) && y < 234 { image::Rgba([0, 200, 0, 255]) } else { image::Rgba([20, 20, 20, 255]) });
        let b = png(i); let j = cover(&b, true).unwrap(); assert!(at(&j, 3, 140)[1] > 150);
        assert!(at(&cover(&b, false).unwrap(), 3, 140)[1] < 60);
    }
    #[test] fn broken_data() { assert!(cover(b"not a picture", false).is_none()); assert!(cover(&[], true).is_none()); }
}
