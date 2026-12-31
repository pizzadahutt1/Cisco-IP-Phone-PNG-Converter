# Phone Background Studio

A local browser tool for creating Cisco 7965/7945 phone backgrounds and matching thumbnails. Open `index.html` in a current browser; no installation, server, or internet connection is required, everything is done locally.

1. Choose or drop an image (PNG, JPEG, BMP, or another format supported by your browser).
2. Drag the image in the preview, or focus the preview and use the arrow keys, to position the crop. Use the zoom slider to adjust its size.
3. Select "Download both PNGs" to create the 320 × 212 background and matching 80 × 53 thumbnail, or download them individually. The background keeps the source filename (`photo.jpg` becomes `photo.png`) and the thumbnail is prefixed with `TN-` (`TN-photo.png`). If a file with that name already exists in your download folder, your browser may add a number to it. Your browser may ask permission to download multiple files. Transparent areas are filled black.

## Updating List.xml

1. Load an image, then select **Choose List.xml** and pick your current list.
2. Check the image folder. It is filled in from the last entry in your list. 7965 phones read from `Desktops/320x212x16`, including its `List.xml`.
3. Select **Download updated List.xml**. An entry for `photo.png` and `TN-photo.png` is added. An existing entry for the same image is replaced instead of duplicated.

Your original file is not modified. Copy the downloaded list and both PNGs to your TFTP server, and add a `tftp-server` line for each new image if your router needs one. To add several images, keep the page open and repeat with each image; each download includes the earlier additions.

The crop has the exact 80:53 aspect ratio (approximately 1.51:1). Exported colors are quantized to RGB565, giving at most 65,536 display colors. PNG does not support a native packed 16-bit RGB565 pixel format, so the files store these colors as 24-bit RGB PNGs (8 bits per channel, no alpha channel). The "16-bit" color reduction refers to the available colors, not the PNG file's bits per pixel. Export requires a browser with the Compression Streams API.

The files must still be deployed and configured on the phone system; this tool does not upload them or generate the phone's background list. See Cisco's [image requirements](https://community.cisco.com/t5/small-business-support-knowledge-base/png-file-requirements-for-custom-background-images-on-7945-or/ta-p/3170871).


## On your router

Update your LIST.XML file (should be in flash:Desktops/320x212x12 and flash:Desktops/320x212x16)

    -Host it on your router

        -router#conf t -> router (config)#tftp-server flash:Desktops/320x212x12/LIST.XML
    -transfer it to your PC 

        -either host a tftp server on your PC and use copy tftp: on the router or use a tftp client and download it from your router

    -Edit it as shown below (if not using the xml updater from the website)

        -Add an entry under the <CiscoIPPhoneImageList> tag like so:
        <ImageItem Image="TFTP:Desktops/320x212x12/<thumbnailfilename>.png"
        URL="TFTP:Desktops/320x212x12/<backgroundfilename>.png"/>
        
    -Copy it back over to your router

Copy the images over to your router 
    -easiest to use tftp, send them to whatever you put in LIST.XML

Host them on your router's tftp server
    -router#conf t -> router (config)#tftp-server flash:<path to file, whatever you put in LIST.XML>/<backgroundfilename>.png 
    -remember to do it for both the image and thumbnail

The phones should pick them up without even having to restart them, just go to settings->user preferences->background images
    -if your background isn't there, try restarting the phone (unplug and replug), if that doesn't work, check your filenames and paths are correct in LIST.XML and everything. 


## Tests

With Node.js 22.15 or newer installed, run `node --test tests\image-processing.test.js`.
